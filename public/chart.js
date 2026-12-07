/**
 * XM 360 Interactive Chart & SVG Drawing Engine
 * Uses LightweightCharts v5 global (`LightweightCharts.*`).
 */

const FIB_LEVELS = [
  { level: 0, color: '#94a3b8', label: '0.0%' },
  { level: 0.236, color: '#38bdf8', label: '23.6%' },
  { level: 0.382, color: '#2dd55b', label: '38.2%' },
  { level: 0.5, color: '#ffc409', label: '50.0%' },
  { level: 0.618, color: '#f97316', label: '61.8%' },
  { level: 0.786, color: '#a855f7', label: '78.6%' },
  { level: 1, color: '#94a3b8', label: '100.0%' },
];

const TOOL_HINTS = {
  cursor: '',
  trend: 'Trend Line: Click start & end points',
  hline: 'Horizontal Line: Click price level',
  fib: 'Fibonacci: Click swing high/low & end point',
  rect: 'Rectangle: Click two opposite corners',
};

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function createChartEngine({ chartEl, drawLayerEl, hintEl, onOhlcChange }) {
  if (!chartEl) {
    throw new Error('createChartEngine requires a valid chartEl element.');
  }
  if (typeof window.LightweightCharts === 'undefined') {
    throw new Error('LightweightCharts global is not loaded.');
  }

  const {
    createChart,
    CandlestickSeries,
    HistogramSeries,
    CrosshairMode,
    LineStyle,
  } = window.LightweightCharts;

  let currentPrecision = 2;
  let currentTfSec = 60;
  let barsCache = [];
  let lastBar = null;
  let activeTool = 'cursor';
  let drawings = [];
  let pendingPoint = null;
  let previewPoint = null;
  let positionLines = [];
  let isDestroyed = false;

  const width = chartEl.clientWidth || 600;
  const height = chartEl.clientHeight || 400;

  const chart = createChart(chartEl, {
    width,
    height,
    layout: {
      background: { type: 'solid', color: '#0f172a' },
      textColor: '#94a3b8',
      fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
      fontSize: 11,
    },
    grid: {
      vertLines: { color: 'rgba(255,255,255,0.05)' },
      horzLines: { color: 'rgba(255,255,255,0.05)' },
    },
    crosshair: {
      mode: CrosshairMode.Normal,
      vertLine: {
        color: 'rgba(148, 163, 184, 0.35)',
        width: 1,
        style: LineStyle.Dashed,
        labelBackgroundColor: '#1e293b',
      },
      horzLine: {
        color: 'rgba(148, 163, 184, 0.35)',
        width: 1,
        style: LineStyle.Dashed,
        labelBackgroundColor: '#1e293b',
      },
    },
    rightPriceScale: {
      borderColor: 'rgba(255, 255, 255, 0.08)',
      scaleMargins: { top: 0.08, bottom: 0.2 },
    },
    timeScale: {
      borderColor: 'rgba(255, 255, 255, 0.08)',
      timeVisible: true,
      secondsVisible: false,
      rightOffset: 4,
      barSpacing: 11,
      minBarSpacing: 4,
    },
    handleScroll: {
      mouseWheel: true,
      pressedMouseMove: true,
      horzTouchDrag: true,
      vertTouchDrag: true,
    },
    handleScale: {
      axisPressedMouseMove: true,
      mouseWheel: true,
      pinch: true,
    },
  });

  const candleSeries = chart.addSeries(CandlestickSeries, {
    upColor: '#2dd55b',
    downColor: '#c5000f',
    borderUpColor: '#2dd55b',
    borderDownColor: '#c5000f',
    wickUpColor: '#2dd55b',
    wickDownColor: '#c5000f',
  });

  const volumeSeries = chart.addSeries(HistogramSeries, {
    priceFormat: { type: 'volume' },
    priceScaleId: 'volume',
  });

  volumeSeries.priceScale().applyOptions({
    scaleMargins: { top: 0.82, bottom: 0 },
  });

  function emitOhlc(bar) {
    if (typeof onOhlcChange === 'function' && bar) {
      onOhlcChange(bar, currentPrecision);
    }
  }

  function updateHint(text) {
    if (!hintEl) return;
    if (text) {
      hintEl.textContent = text;
      hintEl.style.display = 'block';
    } else {
      hintEl.textContent = '';
      hintEl.style.display = 'none';
    }
  }

  function pointFromEvent(ev) {
    if (!drawLayerEl) return null;
    const rect = drawLayerEl.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;

    const price = candleSeries.coordinateToPrice(y);
    if (price == null || !Number.isFinite(price)) return null;

    let time = chart.timeScale().coordinateToTime(x);
    if (time == null && barsCache.length >= 2) {
      // Extrapolate time into whitespace to the right of the last bar
      const logical = chart.timeScale().coordinateToLogical(x);
      if (logical != null) {
        const lastIdx = barsCache.length - 1;
        const step =
          barsCache[lastIdx].time - barsCache[lastIdx - 1].time || currentTfSec;
        time = Math.round(barsCache[lastIdx].time + (logical - lastIdx) * step);
      }
    }

    if (time == null) return null;
    return { time, price };
  }

  function toCoords(pt) {
    if (!pt) return null;
    const y = candleSeries.priceToCoordinate(pt.price);
    if (y == null) return null;

    let x = chart.timeScale().timeToCoordinate(pt.time);
    if (x == null && barsCache.length >= 2) {
      // Fallback logical coordinate for extrapolated future timestamps
      const lastIdx = barsCache.length - 1;
      const lastBarTime = barsCache[lastIdx].time;
      const step = lastBarTime - barsCache[lastIdx - 1].time || currentTfSec;
      const logical = lastIdx + (pt.time - lastBarTime) / step;
      x = chart.timeScale().logicalToCoordinate(logical);
    }

    if (x == null) return null;
    return { x, y };
  }

  function renderShape(shape, isPreview = false) {
    if (!drawLayerEl) return;
    const svgWidth = drawLayerEl.clientWidth || chartEl.clientWidth || 600;
    const opacity = isPreview ? '0.75' : '1';
    const dash = isPreview ? '4 3' : '';

    if (shape.type === 'hline') {
      const y = candleSeries.priceToCoordinate(shape.price);
      if (y == null) return;

      const g = createSvgEl('g', { opacity });
      g.appendChild(
        createSvgEl('line', {
          x1: 0,
          y1: y,
          x2: svgWidth,
          y2: y,
          stroke: '#38bdf8',
          'stroke-width': 1.5,
          'stroke-dasharray': '5 4',
        })
      );

      const labelText = Number(shape.price).toFixed(currentPrecision);
      const pillW = Math.max(46, labelText.length * 7 + 12);
      g.appendChild(
        createSvgEl('rect', {
          x: Math.max(0, svgWidth - pillW - 60),
          y: y - 10,
          width: pillW,
          height: 18,
          rx: 4,
          fill: '#0284c7',
        })
      );
      const txt = createSvgEl('text', {
        x: Math.max(0, svgWidth - pillW - 60) + pillW / 2,
        y: y + 3,
        fill: '#f8fafc',
        'font-size': 10,
        'font-family': 'Inter, sans-serif',
        'font-weight': '600',
        'text-anchor': 'middle',
      });
      txt.textContent = labelText;
      g.appendChild(txt);
      drawLayerEl.appendChild(g);
      return;
    }

    const c1 = toCoords(shape.p1);
    const c2 = toCoords(shape.p2);
    if (!c1 || !c2) return;

    if (shape.type === 'trend') {
      const g = createSvgEl('g', { opacity });
      const lineAttrs = {
        x1: c1.x,
        y1: c1.y,
        x2: c2.x,
        y2: c2.y,
        stroke: '#38bdf8',
        'stroke-width': 2,
      };
      if (dash) lineAttrs['stroke-dasharray'] = dash;
      g.appendChild(createSvgEl('line', lineAttrs));

      for (const pt of [c1, c2]) {
        g.appendChild(
          createSvgEl('circle', {
            cx: pt.x,
            cy: pt.y,
            r: 3.5,
            fill: '#0f172a',
            stroke: '#38bdf8',
            'stroke-width': 1.5,
          })
        );
      }
      drawLayerEl.appendChild(g);
    } else if (shape.type === 'rect') {
      const rx = Math.min(c1.x, c2.x);
      const ry = Math.min(c1.y, c2.y);
      const rw = Math.max(1, Math.abs(c2.x - c1.x));
      const rh = Math.max(1, Math.abs(c2.y - c1.y));

      const rectAttrs = {
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        fill: 'rgba(0, 84, 233, 0.16)',
        stroke: '#3b82f6',
        'stroke-width': 1.5,
        opacity,
      };
      if (dash) rectAttrs['stroke-dasharray'] = dash;
      drawLayerEl.appendChild(createSvgEl('rect', rectAttrs));
    } else if (shape.type === 'fib') {
      const g = createSvgEl('g', { opacity });
      const xStart = Math.min(c1.x, c2.x);
      const xEnd = Math.max(c1.x, c2.x);
      const spanX = Math.max(80, xEnd - xStart);
      const priceDiff = shape.p2.price - shape.p1.price;

      // Guide diagonal
      g.appendChild(
        createSvgEl('line', {
          x1: c1.x,
          y1: c1.y,
          x2: c2.x,
          y2: c2.y,
          stroke: 'rgba(148, 163, 184, 0.45)',
          'stroke-width': 1,
          'stroke-dasharray': '3 3',
        })
      );

      for (const fib of FIB_LEVELS) {
        const lvlPrice = shape.p1.price + priceDiff * fib.level;
        const ly = candleSeries.priceToCoordinate(lvlPrice);
        if (ly == null) continue;

        g.appendChild(
          createSvgEl('line', {
            x1: xStart,
            y1: ly,
            x2: xStart + spanX,
            y2: ly,
            stroke: fib.color,
            'stroke-width': 1,
            'stroke-opacity': 0.85,
          })
        );

        const lbl = createSvgEl('text', {
          x: xStart + 4,
          y: ly - 3,
          fill: fib.color,
          'font-size': 10,
          'font-family': 'Inter, sans-serif',
          'font-weight': '600',
        });
        lbl.textContent = `${fib.label} (${lvlPrice.toFixed(currentPrecision)})`;
        g.appendChild(lbl);
      }
      drawLayerEl.appendChild(g);
    }
  }

  function renderDrawings() {
    if (!drawLayerEl || isDestroyed) return;
    while (drawLayerEl.firstChild) {
      drawLayerEl.removeChild(drawLayerEl.firstChild);
    }

    for (const shape of drawings) {
      renderShape(shape, false);
    }

    if (pendingPoint && previewPoint && activeTool !== 'cursor' && activeTool !== 'hline') {
      renderShape(
        { type: activeTool, p1: pendingPoint, p2: previewPoint },
        true
      );
    }
  }

  function handlePointerDown(ev) {
    if (activeTool === 'cursor') return;
    if (ev.button !== undefined && ev.button !== 0) return;

    const pt = pointFromEvent(ev);
    if (!pt) return;

    if (activeTool === 'hline') {
      drawings.push({ type: 'hline', price: pt.price });
      renderDrawings();
      return;
    }

    if (!pendingPoint) {
      pendingPoint = pt;
      previewPoint = pt;
      renderDrawings();
    } else {
      drawings.push({
        type: activeTool,
        p1: pendingPoint,
        p2: pt,
      });
      pendingPoint = null;
      previewPoint = null;
      renderDrawings();
    }
  }

  function handlePointerMove(ev) {
    if (activeTool === 'cursor' || !pendingPoint) return;
    const pt = pointFromEvent(ev);
    if (!pt) return;
    previewPoint = pt;
    renderDrawings();
  }

  if (drawLayerEl) {
    drawLayerEl.style.pointerEvents = 'none';
    drawLayerEl.addEventListener('pointerdown', handlePointerDown);
    drawLayerEl.addEventListener('pointermove', handlePointerMove);
  }

  const crosshairHandler = (param) => {
    if (isDestroyed) return;
    const bar = param?.seriesData?.get(candleSeries);
    if (bar) {
      emitOhlc(bar);
    } else if (lastBar) {
      emitOhlc(lastBar);
    }
  };

  chart.subscribeCrosshairMove(crosshairHandler);

  const visibleRangeHandler = () => {
    renderDrawings();
  };

  chart.timeScale().subscribeVisibleLogicalRangeChange(visibleRangeHandler);
  chart.timeScale().subscribeVisibleTimeRangeChange(visibleRangeHandler);

  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver((entries) => {
      if (isDestroyed) return;
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        if (w > 0 && h > 0) {
          chart.applyOptions({ width: w, height: h });
          if (drawLayerEl) {
            drawLayerEl.setAttribute('width', String(w));
            drawLayerEl.setAttribute('height', String(h));
          }
          renderDrawings();
        }
      }
    });
    resizeObserver.observe(chartEl);
  }

  function setData(bars, precision = 2) {
    if (isDestroyed) return;
    currentPrecision = Number.isFinite(Number(precision)) ? Number(precision) : 2;
    const minMove = Number(Math.pow(10, -currentPrecision).toFixed(currentPrecision));

    candleSeries.applyOptions({
      priceFormat: {
        type: 'price',
        precision: currentPrecision,
        minMove,
      },
    });

    const normalized = Array.isArray(bars)
      ? bars
          .map((b) => ({
            time: Number(b.time),
            open: Number(b.open),
            high: Number(b.high),
            low: Number(b.low),
            close: Number(b.close),
            volume: Number(b.volume ?? 0),
          }))
          .sort((a, b) => a.time - b.time)
      : [];

    barsCache = normalized;
    lastBar = normalized.length ? { ...normalized[normalized.length - 1] } : null;

    if (normalized.length >= 2) {
      const inferredTf = normalized[normalized.length - 1].time - normalized[normalized.length - 2].time;
      if (inferredTf > 0) currentTfSec = inferredTf;
    }

    candleSeries.setData(
      normalized.map(({ time, open, high, low, close }) => ({
        time,
        open,
        high,
        low,
        close,
      }))
    );

    volumeSeries.setData(
      normalized.map(({ time, open, close, volume }) => ({
        time,
        value: volume,
        color:
          close >= open
            ? 'rgba(45, 213, 91, 0.28)'
            : 'rgba(197, 0, 15, 0.28)',
      }))
    );

    const total = clean.length;
    if (total > 28) {
      chart.timeScale().setVisibleLogicalRange({ from: total - 28, to: total + 3 });
    } else {
      chart.timeScale().fitContent();
    }
    if (lastBar) emitOhlc(lastBar);
    renderDrawings();
  }

  function updateTick(bid, ask, tfSec = 60) {
    if (isDestroyed) return;
    const price = Number(bid ?? ask);
    if (!Number.isFinite(price)) return;

    const step = Number(tfSec) > 0 ? Number(tfSec) : currentTfSec;
    currentTfSec = step;

    const nowSec = Math.floor(Date.now() / 1000);
    const bucketTime = Math.floor(nowSec / step) * step;

    if (!lastBar || bucketTime > lastBar.time) {
      lastBar = {
        time: bucketTime,
        open: price,
        high: price,
        low: price,
        close: price,
        volume: 1,
      };
      barsCache.push({ ...lastBar });
    } else {
      lastBar.high = Math.max(lastBar.high, price);
      lastBar.low = Math.min(lastBar.low, price);
      lastBar.close = price;
      lastBar.volume = (lastBar.volume || 0) + 1;
      if (barsCache.length > 0) {
        barsCache[barsCache.length - 1] = { ...lastBar };
      }
    }

    candleSeries.update({
      time: lastBar.time,
      open: lastBar.open,
      high: lastBar.high,
      low: lastBar.low,
      close: lastBar.close,
    });

    volumeSeries.update({
      time: lastBar.time,
      value: lastBar.volume,
      color:
        lastBar.close >= lastBar.open
          ? 'rgba(45, 213, 91, 0.28)'
          : 'rgba(197, 0, 15, 0.28)',
    });

    emitOhlc(lastBar);
  }

  function setTool(tool) {
    const validTools = ['cursor', 'trend', 'hline', 'fib', 'rect'];
    activeTool = validTools.includes(tool) ? tool : 'cursor';
    pendingPoint = null;
    previewPoint = null;

    if (drawLayerEl) {
      const isDrawing = activeTool !== 'cursor';
      drawLayerEl.style.pointerEvents = isDrawing ? 'all' : 'none';
      drawLayerEl.style.cursor = isDrawing ? 'crosshair' : 'default';
    }

    updateHint(TOOL_HINTS[activeTool] || '');
    renderDrawings();
  }

  function clearDrawings() {
    drawings = [];
    pendingPoint = null;
    previewPoint = null;
    renderDrawings();
  }

  function syncPositions(positions) {
    if (isDestroyed) return;
    for (const line of positionLines) {
      candleSeries.removePriceLine(line);
    }
    positionLines = [];

    if (!Array.isArray(positions)) return;

    for (const pos of positions) {
      const side = String(pos.side || 'BUY').toUpperCase();
      const entry = Number(
        pos.open_price ?? pos.openPrice ?? pos.entry_price ?? pos.price
      );
      const entryColor = side === 'BUY' ? '#2dd55b' : '#c5000f';

      if (Number.isFinite(entry)) {
        positionLines.push(
          candleSeries.createPriceLine({
            price: entry,
            color: entryColor,
            lineWidth: 1,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: `${side} @ ${entry.toFixed(currentPrecision)}`,
          })
        );
      }

      const sl = Number(pos.sl);
      if (pos.sl != null && Number.isFinite(sl) && sl > 0) {
        positionLines.push(
          candleSeries.createPriceLine({
            price: sl,
            color: '#c5000f',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'SL',
          })
        );
      }

      const tp = Number(pos.tp);
      if (pos.tp != null && Number.isFinite(tp) && tp > 0) {
        positionLines.push(
          candleSeries.createPriceLine({
            price: tp,
            color: '#ffc409',
            lineWidth: 1,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'TP',
          })
        );
      }
    }
  }

  function destroy() {
    if (isDestroyed) return;
    isDestroyed = true;

    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }

    chart.unsubscribeCrosshairMove(crosshairHandler);
    chart.timeScale().unsubscribeVisibleLogicalRangeChange(visibleRangeHandler);
    chart.timeScale().unsubscribeVisibleTimeRangeChange(visibleRangeHandler);

    if (drawLayerEl) {
      drawLayerEl.removeEventListener('pointerdown', handlePointerDown);
      drawLayerEl.removeEventListener('pointermove', handlePointerMove);
    }

    positionLines = [];
    drawings = [];
    chart.remove();
  }

  return {
    setData,
    updateTick,
    setTool,
    clearDrawings,
    syncPositions,
    destroy,
  };
}
