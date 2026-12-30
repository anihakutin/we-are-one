"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useEffect } from "react";
import {
  ArrowRight,
  Plus,
  Menu,
  X,
  ShieldCheck,
  FileSearch,
  BookOpen,
  GitFork,
  Network,
  MessagesSquare,
  ChevronRight,
  Play,
  RotateCcw,
} from "lucide-react";
import AgentButton from "./agent-button";
import Chart from "./chart";
import { useAuth, UserButton } from "@clerk/nextjs";
const family = [
  [
    "Isaac Levin",
    "1852 – 1927",
    "Vilna",
    "Father of Samuel",
    "Samuel’s birth and marriage entries identify Isaac Levin, a bookbinder, as his father. Both refer to the same household on Market Street.",
  ],
  [
    "Chana Levin",
    "1857 – 1935",
    "Vilna",
    "Mother of Samuel",
    "Both entries give Chana’s maiden name as Katz. The register distinguishes her from another Chana Levin in the same town.",
  ],
  [
    "Samuel Levin",
    "1881 – 1952",
    "Vilna",
    "Son of Isaac and Chana",
    "Samuel’s birth entry lists Isaac and Chana. His marriage record names the same parents, date of birth and town.",
  ],
  [
    "Rivka Rosen",
    "1886 – 1964",
    "Kovno",
    "Mother of Miriam",
    "Miriam’s birth entry names Rivka Rosen. A second record is needed to confirm that this is the Rivka in the Rosen tree.",
  ],
  [
    "Miriam Levin",
    "1910 – 1998",
    "New York",
    "Daughter of Samuel",
    "Miriam’s birth and marriage records name Samuel Levin as her father. Her mother’s connection to the Rosen family needs review.",
  ],
];
const steps = [
  [
    MessagesSquare,
    "Submit your tree",
    "Share a tree link or use your AI agent to start with one branch.",
  ],
  [
    FileSearch,
    "Find connections",
    "Compare dates, places and relatives across family records.",
  ],
  [
    ShieldCheck,
    "Verify the evidence",
    "Reviewers check the records supporting each generation.",
  ],
  [
    Network,
    "Grow the tree",
    "Approved links bring separate branches into one shared tree.",
  ],
];
const faq = [
  [
    "Who can contribute?",
    "Anyone researching Jewish family history is welcome, including families of mixed heritage. The public demo uses fictional families. Verify your email to browse the shared tree or submit a documented parent–child connection. Two independent reviewers must approve each link.",
  ],
  [
    "What counts as independent evidence?",
    "Two websites can show the same birth entry. That is still one source. A reviewer examines how each record was created, who supplied the information and whether it independently supports the relationship.",
  ],
  [
    "Can living relatives appear in the shared tree?",
    "No. Living relatives and people whose living status is unknown are excluded. Use placeholders for living people when talking with your agent.",
  ],
  [
    "What if records are missing?",
    "An unsupported link stays open. Researchers can look for indirect documentary evidence from other sources, such as probate or household registers. An unresolved gap cannot establish an ancestral chain.",
  ],
];
export function Logo() {
  return (
    <Link className="brand" href="/">
      <svg viewBox="0 0 60 60" width="47" height="47" aria-hidden="true">
        <g fill="currentColor">
          <path d="M29 10Q32 36 12 22Q27 36 27 41Q27 49 14 53Q30 49 46 53Q33 48 33 41Q33 35 48 23Q30 36 32 10L30 32Z" />
          {Array.from({ length: 13 }, (_, i) => (
            <g key={i} transform={"rotate(" + (-111 + i * 18.5) + " 30 30)"}>
              <path d="M30 15 Q23 9 30 2 Q37 9 30 15" />
              <path d="M26 23 Q20 17 26 13 Q30 18 26 23" />
            </g>
          ))}
        </g>
      </svg>
      We Are One
    </Link>
  );
}
function Face({ id }) {
  return (
    <span
      className="face"
      style={{
        backgroundPosition: (id % 3) * 50 + "% " + (id > 2 ? 100 : 0) + "%",
      }}
    />
  );
}
function Tree({ open }) {
  return (
    <div className="tree">
      <div className="olive" />
      <span className="fictionLabel">Fictional family</span>
      <svg viewBox="0 0 700 560" preserveAspectRatio="none" aria-hidden="true">
        {[8, 3].map((w, i) => (
          <path
            key={w}
            d="M235 95 H465 M350 95 V179 Q350 191 338 191 H162 Q150 191 150 203 V260 M150 272 H550 M350 272 V429"
            fill="none"
            stroke={i ? "#ab8445" : "#fff9ea"}
            strokeWidth={w}
          />
        ))}
      </svg>
      {family.map(([name, years], i) => (
        <button key={name} className={"person p" + i} onClick={() => open(i)}>
          <Face id={i} />
          <span className="plate">
            {name}
            <small>{years}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
function Modal({ close, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label="We Are One workspace"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="inside">
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}
const records = [
  [
    "Birth register · New York, 1910",
    "Book 12, entry 84",
    "Miriam Levin, born 6 May. Mother Rivka Rosen, age 24, born in Kovno. Father Samuel Levin, tailor. Informant Samuel.",
  ],
  [
    "Birth index · New York, 1910",
    "Index L, row 18",
    "Transcribed from book 12, entry 84. This copy adds no independent evidence.",
  ],
  [
    "Marriage register · New York, 1934",
    "Book 8, entry 206",
    "Miriam Levin, born 6 May 1910, names parents Samuel Levin, tailor, and Rebecca Rosen of Kovno. Informant Miriam. The Rosen family register also records Rivka as Rebecca.",
  ],
];
function Demo({ initial, chart }) {
  const [view, set] = useState(initial),
    [checked, tick] = useState([]),
    [decision, vote] = useState("");
  const ready = checked.includes(0) && checked.includes(2);
  return (
    <>
      <div className="tag">Interactive demo · Fictional records</div>
      {typeof view === "number" ? (
        <>
          <div className="bio">
            <Face id={view} />
            <div>
              <h2>{family[view][0]}</h2>
              {family[view][1]} · {family[view][2]}
            </div>
          </div>
          <h3>{family[view][3]}</h3>
          <p>{family[view][4]}</p>
          <div className="note">
            <BookOpen />
            {view < 3
              ? "Vilna birth register, 1881, entry 41 · New York marriage register, 1908, entry 25"
              : "New York birth register, 1910, entry 84"}
          </div>
          <button className="primary" onClick={() => set("start")}>
            Explore both trees <ArrowRight />
          </button>
        </>
      ) : view === "start" ? (
        <>
          <h2>Where two trees meet</h2>
          <button className="row" onClick={chart}>
            <Network />
            Navigate the family tree <ChevronRight />
          </button>
          <p>
            Two families submitted their trees. Can we document the missing link
            between Miriam and her mother?
          </p>
          {[
            ["Levin family", "Samuel Levin → Miriam Levin", 4],
            ["Rosen family", "Rivka Rosen · Also recorded as Rebecca", 3],
          ].map(([title, label, id]) => (
            <button className="row" key={title} onClick={() => set(id)}>
              <Face id={id} />
              <span>
                <b>{title}</b>
                {label}
              </span>
              <ChevronRight />
            </button>
          ))}
          <div className="note">
            <FileSearch />
            Miriam’s birth entry mentions Rivka Rosen. A name alone cannot
            establish a relationship.
          </div>
          <button className="primary" onClick={() => set("review")}>
            Review the records <ArrowRight />
          </button>
        </>
      ) : view === "review" ? (
        <>
          <h2>Is Rivka Miriam’s mother?</h2>
          <p>
            Select the independent records that support this link. Check the
            dates, places, informants and family members.
          </p>
          {records.map(([title, ref, body], i) => (
            <label key={ref} className="row">
              <input
                type="checkbox"
                checked={checked.includes(i)}
                onChange={() =>
                  tick(
                    checked.includes(i)
                      ? checked.filter((n) => n !== i)
                      : [...checked, i],
                  )
                }
              />
              <span>
                <b>{title}</b>
                <small>{ref}</small>
                {body}
              </span>
            </label>
          ))}
          <div className="note">
            {Number(checked.includes(0) || checked.includes(1)) +
              Number(checked.includes(2))}{" "}
            of 2 independent sources.{" "}
            {checked.includes(1)
              ? "The index repeats the birth record. Use the original."
              : ready
                ? "The details align across two records. A reviewer must still assess the identities and any conflicts."
                : "Look for the original entries."}
          </div>
          <div className="actions">
            <button
              disabled={!ready || checked.includes(1)}
              className="primary"
              onClick={() => {
                vote("linked");
                set("result");
              }}
            >
              Approve demo link
            </button>
            <button
              className="plain"
              onClick={() => {
                vote("hold");
                set("result");
              }}
            >
              Hold for evidence
            </button>
          </div>
        </>
      ) : (
        <>
          <h2>
            {decision === "hold" ? "Link left open" : "Two branches connected"}
          </h2>
          <p>
            {decision === "hold"
              ? "The trees remain separate. Request an independent record identifying Miriam’s mother before confirming this link."
              : "In this simulation, the reviewer confirmed Rivka’s alternate name and matched Miriam’s birth date, her father’s occupation and her mother’s hometown. Both trees now share this link."}
          </p>
          {[3, 4].map((id) => (
            <div key={id}>
              <button className="row" onClick={() => set(id)}>
                <Face id={id} />
                {family[id][0]} <ChevronRight />
              </button>
              {id === 3 && (
                <strong>
                  {decision === "hold"
                    ? "⋮  Unresolved"
                    : "↓  Mother of · 2 records"}
                </strong>
              )}
            </div>
          ))}
          <div className="note">
            The chain stops at Rivka. A name on a gravestone alone cannot prove
            who her father was.
          </div>
          <button
            className="primary"
            onClick={() => {
              set("start");
              tick([]);
            }}
          >
            <RotateCcw /> Restart demo
          </button>
        </>
      )}
    </>
  );
}
export default function Home({ active = false }) {
  return active ? <ConnectedHome /> : <Landing />;
}
function ConnectedHome() {
  const { isSignedIn, isLoaded } = useAuth();
  return <Landing signed={isSignedIn} loading={!isLoaded} />;
}
const routes = {
  login: "/sign-in",
  tree: "/dashboard/tree",
  admin: "/admin",
  submit: "/dashboard/import",
  pilot: "/dashboard",
};
function Landing({ signed = false, loading = false }) {
  const router = useRouter();
  const account = loading ? "Account" : signed ? "Dashboard" : "Sign in";
  const [modal, show] = useState(null),
    [menu, toggle] = useState(false);
  useEffect(() => {
    const route = () => {
      const [hash, person] = location.hash.slice(1).split("/");
      if (hash === "demo-tree") {
        show("demo-tree");
        return;
      }
      if (hash === "tree" && /^[a-f0-9-]{36}$/i.test(person || "")) {
        router.replace("/dashboard/tree/" + person);
        return;
      }
      if (["admin", "tree", "submit", "login", "pilot"].includes(hash))
        router.replace(hash === "login" ? "/dashboard" : routes[hash]);
    };
    route();
    window.addEventListener("hashchange", route);
    return () => window.removeEventListener("hashchange", route);
  }, []);
  function open(x) {
    toggle(false);
    if ((x === "tree" || x === "submit") && !signed && !loading) {
      router.push("/sign-up?redirect_url=" + encodeURIComponent(routes[x]));
      return;
    }
    if (Object.hasOwn(routes, x)) {
      router.push(
        x === "login" && (signed || loading) ? "/dashboard" : routes[x],
      );
      return;
    }
    show(x);
  }
  return (
    <main id="top">
      <header>
        <div className="wrap bar">
          <Logo />
          <nav className={menu ? "expanded" : ""} onClick={() => toggle(false)}>
            <a href="#how">How it works</a>
            <a href="#standards">Our standards</a>
            <button className="plain" onClick={() => open("tree")}>
              Public tree
            </button>
            <button className="mobile" onClick={() => open("login")}>
              {account}
            </button>
          </nav>
          <div className="actions">
            <button className="plain signin" onClick={() => open("login")}>
              {account}
            </button>
            {signed ? <UserButton /> : <AgentButton header />}
            <button
              className="mobile"
              aria-label="Menu"
              onClick={() => toggle(!menu)}
            >
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <section className="hero">
        <div className="wrap stage">
          <div className="intro">
            <div className="tag">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                aria-hidden="true"
              >
                <path d="M12 2 3 17h18Z M12 22 3 7h18Z" />
              </svg>{" "}
              The Jewish family tree project
            </div>
            <h1>
              One people.
              <br />
              <em>One family tree.</em>
            </h1>
            <p>
              Explore your Jewish ancestry and add your family’s branch. Each
              documented connection can help another family find its roots.
            </p>
            <div className="actions mainChoices">
              <button className="primary" onClick={() => open("submit")}>
                <GitFork className="fork" /> Submit your tree
              </button>
              <button className="outline" onClick={() => open("tree")}>
                <Network /> View public tree
              </button>
            </div>
            <div className="privacy">
              {signed
                ? "Your tree stays private until you choose connections for review."
                : "Create an account to explore or submit. You choose what to share."}
            </div>
            <div className="actions secondaryChoices">
              <AgentButton />
              <button className="plain" onClick={() => open("start")}>
                <Play /> Explore demo
              </button>
            </div>
          </div>
          <Tree open={open} />
        </div>
      </section>
      <section className="wrap section" id="how">
        <div className="title">
          <i />
          How it works
          <i />
        </div>
        <div className="steps">
          {steps.map(([Icon, title, body], i) => (
            <article key={title}>
              <div className="icon">
                <Icon />
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
              {i < 3 && <ArrowRight className="arrow" />}
            </article>
          ))}
        </div>
      </section>
      <div className="actions join">
        <button className="outline" onClick={() => open("tree")}>
          View public tree <ArrowRight />
        </button>
        <button className="primary" onClick={() => open("submit")}>
          <Plus /> Submit your tree
        </button>
      </div>
      <section id="standards">
        <div className="wrap section">
          <div className="tag">Our standards</div>
          <h2>Every generation needs evidence.</h2>
          <p>
            We follow the Genealogical Proof Standard. Reviewers search for
            relevant records, cite each source, compare the evidence, resolve
            conflicts and explain their conclusion. We also require two
            independent documentary sources per link.
          </p>
          <button className="outline" onClick={() => open("start")}>
            Try a fictional review <ArrowRight />
          </button>
        </div>
      </section>
      <section id="faq" className="wrap section">
        <h2>Frequently asked questions</h2>
        {faq.map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
      <footer>
        <div className="wrap bar">
          <Logo />
          <button className="plain" onClick={() => open("login")}>
            {account}
          </button>
          <a href="#top">Back to top ↑</a>
        </div>
      </footer>
      {modal === "demo-tree" ? (
        <Chart
          start={
            /^(?:[0-9]|1[0-7])$/.test(location.hash.split("/")[1])
              ? location.hash.split("/")[1]
              : "0"
          }
          close={() => {
            window.history.replaceState(null, "", "/");
            show(null);
          }}
        />
      ) : (
        modal !== null && (
          <Modal
            close={() => {
              window.history.replaceState(null, "", "/");
              show(null);
            }}
          >
            <Demo initial={modal} chart={() => show("demo-tree")} />
          </Modal>
        )
      )}
    </main>
  );
}
