"use client";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";

const prompt = `Help me start a private, evidence-based family tree for the We Are One Jewish genealogy project. Start by asking which deceased relative I want to research and what I remember about them. Ask one short question at a time. Work entirely in this conversation, without requiring files, plugins or a particular AI service.

Protect living or possibly living people. Use placeholders for them and don't ask for sensitive personal details. Keep my information private. Never publish, submit, contact anyone, or share my research without explicit permission.

Preserve original names, scripts, places, dates and uncertainties. Keep family stories separate from documentary evidence. Match identities across generations using dates, locations, relatives and other context. A similar name never establishes identity or Jewish ancestry.

For each parent-child link, identify the relationship type, compare at least two independent documentary sources, cite the exact records and passages actually inspected, identify conflicting evidence and explain what remains uncertain. Copies of a record count once. If you can't access archives, say so and suggest what to search. Never invent records or citations. Keep unsupported links open and stop the documented chain at gaps.

After each step, show a small updated tree, an evidence summary and the next most useful question. When I ask for an export, give me a single JSON object with a people array. Each person needs a unique local string id, name, born (year or empty string), place (birthplace or empty string), parents (array of parent IDs) and source (citation or empty string). Where available include a top-level sources array with id, name, original record ID (root), public HTTPS url and note. Reference those IDs from people using sourceIds and from facts using person, date, note and source. Include direct public records only, never signed or private links. Also include a links array. For each connection use parent and child (local IDs). For documented connections add kind ("recorded parent", "biological parent" or "adoptive parent"), sources (two objects each with root, citation and excerpt, using distinct original record IDs, full archive locators and exact passages naming both people), deathEvidence (object with parent and child death citations, at least 30 characters each), and research (at least 30 characters explaining identities, conflicts and conclusions). Leave incomplete evidence out, never rewrite quotations to fit the checks. Include only authorized deceased people and exclude conjectural links. Tell me to paste it into https://jewishfamilytree.org/dashboard/import for private processing. Do not claim that We Are One has received or approved anything.`;

export default function AgentButton({ header = false }) {
  const [copied, set] = useState(false);
  const fallback = useRef(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function begin() {
    try {
      await navigator.clipboard.writeText(prompt);
      clearTimeout(timer.current);
      set(true);
      timer.current = setTimeout(() => set(false), 4500);
    } catch {
      const dialog = fallback.current;
      dialog.showModal();
      dialog.querySelector("textarea").select();
    }
  }
  return (
    <>
      <button
        className={"primary agent" + (header ? " add" : "")}
        onClick={begin}
        aria-label="Begin with your agent"
      >
        <span className="agents" aria-hidden="true">
          {["claude-color", "openai", "grok"].map((name) => (
            <span key={name}>
              <img
                src={"/agents/" + name + ".svg"}
                width="18"
                height="18"
                alt=""
              />
            </span>
          ))}
        </span>
        {copied ? (
          <>
            <Check size={16} /> Prompt copied
          </>
        ) : (
          "Begin with your agent"
        )}
      </button>
      <span role="status" className={copied ? "copied" : ""}>
        {copied ? "Prompt copied. Paste it into your favorite AI chat." : ""}
      </span>
      <dialog
        ref={fallback}
        aria-label="Copy the starter prompt"
        onClick={(e) => {
          if (e.target === fallback.current) fallback.current.close();
        }}
      >
        <div className="inside">
          <button
            className="close"
            aria-label="Close prompt"
            onClick={() => fallback.current.close()}
          >
            <X />
          </button>
          <h2>Begin with your agent</h2>
          <p>
            Your browser blocked automatic copying. Copy this prompt and paste
            it into any AI chat.
          </p>
          <textarea
            aria-label="Starter prompt"
            rows={10}
            readOnly
            value={prompt}
            onFocus={(e) => e.target.select()}
          />
        </div>
      </dialog>
    </>
  );
}
