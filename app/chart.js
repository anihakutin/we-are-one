"use client";
import Link from "next/link";
import { useEffect, useState, useRef } from "react";
import {
  ArrowLeft,
  Plus,
  Minus,
  Maximize2,
  Search,
  X,
  Link2,
  ChevronRight,
  Network,
  ChartPie,
} from "lucide-react";
import { exampleTree, layout, relatives } from "../lib/diagram.mjs";
const palette = ["#dacaac", "#b9d8bb", "#bcd2e1", "#e2bfbb"];
const initials = (p) =>
  p.name
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("");
function label(name, length) {
  return name.length > length ? name.slice(0, length - 1) + "…" : name;
}
function Names({ p, y = 0, size = 15, limit = 14 }) {
  const [first, ...rest] = p.name.split(" ");
  return (
    <text
      y={y}
      textAnchor="middle"
      fontSize={size}
      fill="#1f352d"
      pointerEvents="none"
    >
      <tspan x="0" dy={rest.length ? "-0.1em" : "0.3em"}>
        {label(first, limit)}
      </tspan>
      <tspan x="0" dy="1.18em" fontSize=".87em">
        {label(rest.join(" "), limit)}
      </tspan>
    </text>
  );
}
function Diagram({ people, focus, depth, fan, choose }) {
  const nodes = layout(people, focus.id, depth);
  const radius = 64 + (depth - 1) * 110;
  const width = fan ? radius * 2 + 28 : Math.max(680, 2 ** (depth - 1) * 144);
  const height = fan ? radius * 1.31 + 85 : depth * 110 + 18;
  const point = (r, a) => [Math.sin(a) * r, -Math.cos(a) * r];
  const xy = ({ level, slot }) => [
    ((slot + 0.5) * width) / 2 ** level,
    height - 60 - level * 110,
  ];
  function props(p) {
    return !p
      ? {}
      : {
          role: "button",
          tabIndex: 0,
          "aria-label": "View " + p.name,
          onClick: () => choose(p),
          onKeyDown: (e) => {
            if (["Enter", " "].includes(e.key)) {
              e.preventDefault();
              choose(p);
            }
          },
        };
  }
  return (
    <svg
      className="pedigree"
      viewBox={
        fan
          ? [-width / 2, -radius - 10, width, height].join(" ")
          : [0, 0, width, height].join(" ")
      }
      aria-label={fan ? "Ancestry fan" : "Family tree"}
    >
      {!fan &&
        nodes.slice(1).map((n) => {
          const [x, y] = xy(n),
            [px, py] = xy({ level: n.level - 1, slot: Math.floor(n.slot / 2) });
          return (
            <path
              key={n.level + "-" + n.slot}
              d={"M" + x + " " + y + " V" + (y + 55) + " H" + px + " V" + py}
              fill="none"
              stroke="#a4a895"
              strokeWidth={2}
            />
          );
        })}
      {nodes.map(({ person: p, slot, level, kind }) => {
        const key = level + "-" + slot;
        const color = !p
          ? "#edece5"
          : level === 0
            ? "#224b3d"
            : level === 1
              ? ["#cfc0a7", "#adc6d8"][slot]
              : palette[Math.floor((slot * 4) / 2 ** level)];
        const title = p
          ? p.name + " · " + p.born + (kind ? " · " + kind : "")
          : "Unknown";
        if (!fan)
          return (
            <g
              key={key}
              {...props(p)}
              transform={"translate(" + xy({ level, slot }) + ")"}
            >
              <title>{title}</title>
              <rect
                x="-65"
                y="-37"
                width="130"
                height="74"
                rx="11"
                fill={level ? color : "#d3e5d9"}
              />
              {p ? (
                <>
                  <Names p={p} y={-8} size={14} />
                  <text textAnchor="middle" y={25} fontSize={12}>
                    {p.born}
                  </text>
                </>
              ) : (
                <text textAnchor="middle" y="5" fill="#8b8a82" fontSize="13">
                  Unknown
                </text>
              )}
            </g>
          );
        if (!level)
          return (
            <g key={key} {...props(p)}>
              <circle r="60" fill="#fffdf7" />
              <circle r="39" fill={color} />
              <text textAnchor="middle" y="8" fill="white" fontSize="24">
                {initials(p)}
              </text>
              <text textAnchor="middle" y="81" fontSize="21">
                {label(p.name, 24)}
              </text>
              <text textAnchor="middle" y="103" fontSize="15">
                {p.born}
              </text>
            </g>
          );
        const a = 3.66 / 2 ** level,
          start = -1.83 + a * slot,
          end = start + a,
          mid = start + a / 2;
        const r = 64 + (level - 1) * 110,
          R = r + 110;
        const arc =
          "M" +
          point(r, start) +
          " L" +
          point(R, start) +
          " A" +
          R +
          " " +
          R +
          " 0 0 1 " +
          point(R, end) +
          " L" +
          point(r, end) +
          " A" +
          r +
          " " +
          r +
          " 0 0 0 " +
          point(r, start) +
          " Z";
        const angle =
          (mid * 180) / Math.PI + (level >= 3 ? (mid < 0 ? 90 : -90) : 0);
        return (
          <g key={key} {...props(p)}>
            <title>{title}</title>
            <path d={arc} fill={color} stroke="#fffdf6" strokeWidth={2} />
            <g
              transform={
                "translate(" +
                point((r + R) / 2, mid) +
                ") rotate(" +
                angle +
                ")"
              }
            >
              {p ? (
                <Names p={p} size={level > 2 ? 14 : 17} limit={12} />
              ) : (
                <text fill="#928e82" textAnchor="middle" fontSize="13" y="4">
                  —
                </text>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

export default function Chart({ load, start = "0", close, privateTree }) {
  const demo = !load && !privateTree;
  const [data, set] = useState(privateTree || (demo ? exampleTree : [])),
    [id, root] = useState(start),
    [selected, select] = useState(),
    [history, trail] = useState([]),
    [depth, levels] = useState(demo ? 4 : 3),
    [fan, style] = useState(true),
    [zoom, scale] = useState(1),
    [query, search] = useState(""),
    [message, notify] = useState(""),
    [error, fail] = useState("");
  const ref = useRef(),
    frame = useRef(),
    drag = useRef(null),
    moved = useRef(false);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(timer);
  }, [message]);
  const focus = data.find((p) => p.id === id);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    if (!load) return;
    let ignore = false;
    set([]);
    fail("");
    load("neighborhood", id)
      .then((rows) => {
        if (!ignore) {
          set(rows);
          if (!rows.length) fail("This person is not in the shared tree.");
        }
      })
      .catch((e) => {
        if (!ignore) fail(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [id, demo, load]);
  useEffect(() => {
    const el = frame.current;
    if (el) {
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
      el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
    }
  }, [focus, depth, fan, zoom]);
  function change(next, back = false) {
    if (next !== id) {
      trail((old) => (back ? old.slice(0, -1) : [...old, id]));
      root(next);
    }
    select(null);
    search("");
    scale(1);
    notify("");
  }
  function pick(p) {
    if (!moved.current) select(p);
  }
  const shown = selected || focus;
  const links = focus ? relatives(data, focus.id) : [];
  const options = query.trim()
    ? data
        .filter((p) =>
          p.name.toLowerCase().includes(query.trim().toLowerCase()),
        )
        .slice(0, 15)
    : [];
  const url =
    "https://jewishfamilytree.org/" +
    (demo ? "#demo-tree" : "dashboard/tree") +
    "/" +
    id;
  useEffect(() => {
    if (!privateTree)
      window.history.replaceState(
        null,
        "",
        demo ? new URL(url).hash : new URL(url).pathname,
      );
  }, [url]);
  return (
    <dialog
      className="explorer"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (selected) select(null);
        else close();
      }}
      aria-label="Family tree explorer"
    >
      <div className="chartBar">
        <button onClick={close}>
          <X /> Close
        </button>
        <strong>
          {privateTree
            ? "Private draft"
            : demo
              ? "Fictional family tree"
              : "Public family tree"}
        </strong>
        {privateTree ? (
          <span>Unverified</span>
        ) : (
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                notify("Link copied");
              } catch {
                notify(url);
              }
            }}
          >
            <Link2 />
            Share
          </button>
        )}
      </div>
      {message && (
        <button className="chartMsg" onClick={() => notify("")}>
          {message}
        </button>
      )}
      {!focus ? (
        <div className="note">{error || "Loading family…"}</div>
      ) : (
        <div className="chartBody">
          <div className="familyCanvas">
            <div className="chartTools">
              <button
                disabled={!history.length}
                onClick={() => change(history.at(-1), true)}
              >
                <ArrowLeft />
                Back
              </button>
              <label>
                <Search />
                <input
                  type="search"
                  placeholder="Find in this family"
                  aria-label="Find in this family"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {query && (
                <div className="hits">
                  {options.length
                    ? options.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => {
                            search("");
                            select(p);
                          }}
                        >
                          {p.name} · {p.born}
                        </button>
                      ))
                    : "No matching relatives"}
                </div>
              )}
            </div>
            <div
              ref={frame}
              className="chartFrame"
              tabIndex={0}
              aria-label="Scrollable ancestry diagram"
              onPointerDown={(e) => {
                moved.current = false;
                drag.current = [
                  e.clientX,
                  e.clientY,
                  e.currentTarget.scrollLeft,
                  e.currentTarget.scrollTop,
                ];
              }}
              onPointerMove={(e) => {
                if (!drag.current || !e.buttons || e.pointerType !== "mouse")
                  return;
                const [x, y, l, t] = drag.current;
                if (Math.hypot(x - e.clientX, y - e.clientY) > 5) {
                  moved.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  e.currentTarget.scrollTo(
                    l + x - e.clientX,
                    t + y - e.clientY,
                  );
                }
              }}
              onPointerUp={() => {
                drag.current = null;
                setTimeout(() => (moved.current = false), 0);
              }}
              onPointerCancel={() => (drag.current = null)}
            >
              <div
                className="drawing"
                style={{
                  width: zoom * 100 + "%",
                  height: zoom * 100 + "%",
                  minWidth:
                    zoom * (fan ? 0 : Math.max(680, 2 ** (depth - 1) * 144)),
                }}
              >
                <Diagram
                  people={data}
                  focus={focus}
                  depth={depth}
                  fan={fan}
                  choose={pick}
                />
              </div>
            </div>
            <div className="chartControls">
              <button
                onClick={() => {
                  style(!fan);
                  scale(1);
                }}
              >
                {fan ? <Network /> : <ChartPie />}
                {fan ? "Tree" : "Fan"}
              </button>
              <select
                aria-label="Generations"
                value={depth}
                onChange={(e) => levels(+e.target.value)}
              >
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} generations
                  </option>
                ))}
              </select>
              <button
                aria-label="Zoom out"
                disabled={zoom <= 0.75}
                onClick={() => scale(zoom - 0.25)}
              >
                <Minus />
              </button>
              <button
                aria-label="Reset view"
                onClick={() => {
                  scale(1);
                  let e = frame.current;
                  e.scrollTo(
                    (e.scrollWidth - e.clientWidth) / 2,
                    (e.scrollHeight - e.clientHeight) / 2,
                  );
                }}
              >
                <Maximize2 />
              </button>
              <button
                aria-label="Zoom in"
                disabled={zoom >= 3}
                onClick={() => scale(zoom + 0.25)}
              >
                <Plus />
              </button>
            </div>
          </div>
          <aside key={shown.id} className="chartProfile">
            {selected && (
              <button className="plain" onClick={() => select(null)}>
                <ArrowLeft /> {focus.name}
              </button>
            )}
            <div className="tag">
              {selected ? "Selected person" : "In focus"}
            </div>
            <h2>{shown.name}</h2>
            <p>
              {[shown.birth || shown.born, shown.place]
                .filter(Boolean)
                .join(" · ") || "Birth details unknown"}
            </p>
            {selected && selected.id !== id ? (
              <button className="primary" onClick={() => change(selected.id)}>
                Center on {shown.name.split(" ")[0]} <ChevronRight />
              </button>
            ) : (
              <>
                <h3>Family connections</h3>
                {!links.length && <p>No documented links.</p>}
                {links.map((p) => (
                  <button
                    key={p.id}
                    className={
                      p.label.startsWith("Sibling") ? "kin sibling" : "kin"
                    }
                    onClick={() => change(p.id)}
                  >
                    <span>
                      <b>{p.name}</b>
                      <small>
                        {p.label} · {p.born}
                      </small>
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </>
            )}
            {load && (
              <Link className="textLink" href="/dashboard/import">
                Submit your tree →
              </Link>
            )}
            <p className="chartHint">
              {privateTree
                ? "Private draft. Check My submissions for review status."
                : demo
                  ? "Illustrative connections after the fictional review."
                  : "Only approved links appear. Private records stay hidden."}{" "}
              The chart shows two parents per person. Select a relative to
              explore their branch. Blank segments mark gaps.
            </p>
          </aside>
        </div>
      )}
    </dialog>
  );
}
