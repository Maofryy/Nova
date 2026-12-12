import { useEffect, useRef, useState } from 'react';
import { fmt } from '../domain/dates';
import { formatMinutes } from '../domain/format';

interface Row {
  week: string;
  minutes: number;
}

function niceMax(v: number): number {
  if (v <= 60) return 60;
  const step = v <= 300 ? 60 : v <= 600 ? 120 : 300;
  return Math.ceil(v / step) * step;
}

/**
 * Minutes de révision par semaine : une seule série (pas de légende), barres fines à
 * bout arrondi, ligne d'objectif en pointillés nommée, info-bulle au toucher, tableau.
 */
export function WeeklyChart({ data, target }: { data: Row[]; target: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(320);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const height = 168;
  const pad = { top: 22, right: 8, bottom: 22, left: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(target, ...data.map((d) => d.minutes)) * 1.1);
  const ticks = [0, max / 2, max];
  const band = plotW / data.length;
  const barW = Math.min(24, band - 2);
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const last = data.length - 1;
  const shown = active ?? last;

  return (
    <div className="col" style={{ gap: 8 }}>
      <div ref={wrap} style={{ position: 'relative' }}>
        <svg width={width} height={height} role="img" aria-label="Minutes de révision par semaine, 8 dernières semaines">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={pad.left - 6} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="var(--dim)" fontFamily="var(--display)">
                {t >= 60 ? `${Math.round((t / 60) * 10) / 10} h` : `${t}`}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.left + band * i + (band - barW) / 2;
            const h = Math.max(0, (d.minutes / max) * plotH);
            const top = pad.top + plotH - h;
            const r = Math.min(4, h);
            const path =
              h > 0
                ? `M${x},${pad.top + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${pad.top + plotH} Z`
                : '';
            return (
              <g key={d.week}>
                {path && (
                  <path
                    d={path}
                    fill="var(--chart-bar)"
                    opacity={active === null || active === i ? 1 : 0.45}
                    style={{ transition: 'opacity .15s' }}
                  />
                )}
                <text
                  x={pad.left + band * i + band / 2}
                  y={height - 6}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill={i === last ? 'var(--text)' : 'var(--dim)'}
                  fontFamily="var(--display)"
                >
                  {fmt(d.week, 'd/MM')}
                </text>
                {/* Zone de toucher plus large que la barre. */}
                <rect
                  x={pad.left + band * i}
                  y={pad.top}
                  width={band}
                  height={plotH + 16}
                  fill="transparent"
                  onPointerEnter={() => setActive(i)}
                  onPointerLeave={() => setActive(null)}
                  onClick={() => setActive(active === i ? null : i)}
                  style={{ cursor: 'pointer' }}
                />
              </g>
            );
          })}
          {target > 0 && (
            <g pointerEvents="none">
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(target)}
                y2={y(target)}
                stroke="var(--muted)"
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
              <text x={width - pad.right} y={y(target) - 6} textAnchor="end" fontSize="10.5" fill="var(--muted)" fontFamily="var(--display)">
                objectif {formatMinutes(target)}
              </text>
            </g>
          )}
        </svg>
      </div>
      <div className="row between small">
        <span className="muted">Semaine du {fmt(data[shown].week, 'd MMM')}</span>
        <span className="num" style={{ fontWeight: 700 }}>
          {formatMinutes(data[shown].minutes)}
        </span>
      </div>
      <details>
        <summary className="tiny muted">Voir le tableau</summary>
        <table className="table" style={{ marginTop: 6 }}>
          <thead>
            <tr>
              <th>Semaine du</th>
              <th style={{ textAlign: 'right' }}>Temps</th>
              <th style={{ textAlign: 'right' }}>Objectif</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.week}>
                <td>{fmt(d.week, 'd MMM yyyy')}</td>
                <td style={{ textAlign: 'right' }}>{formatMinutes(d.minutes)}</td>
                <td style={{ textAlign: 'right' }}>{formatMinutes(target)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
