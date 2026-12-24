import { Fragment, useEffect, useRef, useState } from "react";
import { type ProofFile, type Ranged, proof, proofOf, statements } from "./api";
import type { Answered } from "./App";
import { download } from "./calendar";
import { Command } from "./Command";
import { loadCore } from "./core";
import type { Work } from "./plan";
import { workFrom } from "./plan-file";
import { fill, longDay, money, text, word } from "./text";

const all = statements();
const lean = "lean +leanprover/lean4:v4.37.1";

/** What is proved about this plan: the exact statement behind each answer, the proof file, and how to check it. */
export function Proof({
  answered,
  ranged,
  file,
  onOpen,
}: {
  answered: Answered | null;
  ranged: Ranged | null;
  file: string | null;
  onOpen: (work: Work) => void;
}) {
  const [made, setMade] = useState<{ work: Work; proof: ProofFile } | null>(null);
  const [broken, setBroken] = useState(false);
  const work = answered?.work ?? null;
  useEffect(() => {
    if (!work) return;
    const stop = new AbortController();
    void proof(work, stop.signal).then((result) => {
      if (stop.signal.aborted) return;
      if (result.ok) setMade({ work, proof: result.answer });
      setBroken(!result.ok);
    });
    return () => stop.abort();
  }, [work]);

  const answer = answered?.answer;
  // JSON has the names in no useful order. The texts have them in the order of the checks.
  const order = Object.keys(text.proof.about);
  const named = (group: string, theorems: Record<string, string>): [string, string][] =>
    Object.entries(theorems)
      .map(([check, name]): [string, string] => [group + check, name])
      .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b));
  // When choices look alike, other checks compare the ways to choose, and no changes are offered.
  const best: [string, string][] =
    work && work.alike.length > 0
      ? [["compare.alike", "Rainproof.alike_best"]]
      : [
          ["compare.found", "Rainproof.best_some"],
          ["compare.none", "Rainproof.best_none"],
          ["compare.limited", "Rainproof.bestWithin_some"],
          ["compare.limitedNone", "Rainproof.bestWithin_none"],
          ["fixes", "Rainproof.fixes_work"],
        ];
  const behind: [string, string][] = [
    ...(answer
      ? answer.settled
        ? named("", answer.theorems)
        : [
            ...named("open.", answer.whatever.theorems),
            ...named("right.", answer.right?.theorems ?? {}),
          ]
      : []),
    ...(ranged ? named("range.", ranged.theorems) : []),
    ...best,
    ["file.read", "Rainproof.parse_print"],
    ["file.plan", "Rainproof.decode_encode"],
    ["file.fits", "Rainproof.decode_fits"],
  ];
  const ready = made && made.work === work ? made.proof : null;
  const content = ready?.file ?? null;
  const name = `${file ?? "rainproof"}.lean`;
  const get = async () => {
    if (content === null) return;
    try {
      download(name, "text/plain", (await loadCore()) + content);
      setBroken(false);
    } catch {
      setBroken(true);
    }
  };
  return (
    <>
      <section className="panel" aria-labelledby="proof-title">
        <h2 id="proof-title">{text.proof.title}</h2>
        <p>{text.proof.intro}</p>
        <h3>{text.proof.answers}</h3>
        <ul className="statements">
          {behind.map(([check, theorem]) => (
            <li key={check}>
              <details>
                <summary>{word(text.proof.about, check)}</summary>
                <p>{all[theorem]?.says}</p>
                <p className="soft">{text.proof.statement}</p>
                <pre tabIndex={0} lang="en-GB">
                  {all[theorem]?.lean}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel" aria-labelledby="file-title">
        <h2 id="file-title">{text.proof.fileTitle}</h2>
        <p>{text.proof.fileIntro}</p>
        {broken && (
          <p role="alert" className="error">
            {text.errors.offline}
          </p>
        )}
        {ready && content === null ? (
          <p>{text.proof.fileAlike}</p>
        ) : ready ? (
          <>
            <div className="buttons">
              <button type="button" className="strong" onClick={() => void get()}>
                {text.proof.download}
              </button>
            </div>
            <p className="soft">{text.proof.filePrivate}</p>
            <h3>{text.proof.fileHas}</h3>
            <Proved proved={ready.proved} home={made?.work.plan.home ?? ""} />
            {work && work.ranges.length > 0 && !ready.proved.some((x) => /Ranges$/.test(x.name)) && (
              <p>{text.proof.fileRange}</p>
            )}
            <p>{text.proof.fileCheck}</p>
          </>
        ) : (
          <p>{answered ? text.answer.working : text.proof.waiting}</p>
        )}
        <h3>{text.proof.howTitle}</h3>
        <ol className="steps">
          <li>
            <p>{text.proof.install}</p>
            <p>{text.proof.installUnix}</p>
            <Command words="curl https://elan.lean-lang.org/elan-init.sh -sSf | sh" />
            <Command words="source $HOME/.elan/env" />
            <p>{text.proof.installWindows}</p>
            <Command words="curl -O --location https://elan.lean-lang.org/elan-init.ps1" />
            <Command words="powershell -ExecutionPolicy Bypass -f elan-init.ps1" />
            <Command words="del elan-init.ps1" />
          </li>
          <li>
            <p>{text.proof.run}</p>
            <Command words={`${lean} ${name}`} />
          </li>
          <li>
            <p>{text.proof.result}</p>
          </li>
        </ol>
        <p>{text.proof.ready}</p>
        <ul className="bullets">
          <li>
            <a href="lean/rainproof-core.lean" download>
              {text.proof.readyCore}
            </a>
          </li>
          <li>
            <a href="lean/rainproof-ana.lean" download>
              {text.proof.readyExample}
            </a>
          </li>
        </ul>
        <Others onOpen={onOpen} />
        <h3>{text.proof.notTitle}</h3>
        <ul className="bullets">
          {text.proof.not.map((what) => (
            <li key={what}>{what}</li>
          ))}
        </ul>
      </section>
    </>
  );
}

type Theorem = ProofFile["proved"][number];

/** What a theorem says, in the language of the page. The comments in the file say the same in English. */
function saysText({ words: { key, values } }: Theorem, home: string): string {
  const { day, amount, ...others } = values;
  const sentence = fill(word(text.proof.says, key), {
    ...others,
    ...(day !== undefined && { day: longDay(day) }),
    ...(amount !== undefined && { amount: money(amount, home) }),
  });
  return values.counting ? `${sentence} ${text.proof.says.counting}` : sentence;
}

/** The theorems of a proof file, as they follow each other in it. */
function Proved({ proved, home }: { proved: Theorem[]; home: string }) {
  return (["answers", "logic", "policies"] as const).map((part) => {
    const here = proved.filter((x) => x.part === part);
    if (here.length === 0) return null;
    return (
      <Fragment key={part}>
        <h4>{text.proof.parts[part]}</h4>
        <ul className="bullets theorems">
          {here.map((x) => (
            <li key={x.name}>
              {saysText(x, home)} <code>{x.name}</code>
            </li>
          ))}
        </ul>
      </Fragment>
    );
  });
}

/** What a chosen file turned out to be. */
type Looked = null | "working" | "different" | { work: Work; proved: ProofFile["proved"] };

const marker = "-- rainproof-plan ";

/** The plan of a proof file that this page would write, or `null` if the file is anything else. The file is only read:
 * nothing in it is opened or run. The page writes the file again from the plan in its last line, and the two must be the
 * same to the last byte. */
async function lookAt(chosen: File): Promise<Looked> {
  try {
    // A proof file is the core and one plan. Nothing near this size is one.
    if (chosen.size > 32 * 1024 * 1024) return "different";
    const bytes = new Uint8Array(await chosen.arrayBuffer());
    const last = new TextDecoder().decode(bytes).trimEnd().split("\n").at(-1) ?? "";
    if (!last.startsWith(marker)) return "different";
    const binary = atob(last.slice(marker.length));
    const document = new TextDecoder("utf-8", { fatal: true }).decode(
      Uint8Array.from(binary, (c) => c.charCodeAt(0)),
    );
    const result = await proofOf(document);
    if (!result.ok || result.answer.file === null) return "different";
    const ours = new TextEncoder().encode((await loadCore()) + result.answer.file);
    if (ours.length !== bytes.length || !ours.every((byte, n) => byte === bytes[n])) return "different";
    return { work: workFrom(JSON.parse(document)), proved: result.answer.proved };
  } catch {
    return "different";
  }
}

/** The part about a proof file that somebody else sent. */
function Others({ onOpen }: { onOpen: (work: Work) => void }) {
  const [looked, setLooked] = useState<Looked>(null);
  const chooser = useRef<HTMLInputElement>(null);
  return (
    <div className="others">
      <p>{text.proof.others}</p>
      <div className="buttons">
        <button type="button" onClick={() => chooser.current?.click()}>
          {text.proof.otherButton}
        </button>
        <input
          ref={chooser}
          type="file"
          accept=".lean,text/plain"
          hidden
          onChange={(e) => {
            const [chosen] = e.target.files ?? [];
            e.target.value = "";
            if (!chosen) return;
            setLooked("working");
            void lookAt(chosen).then(setLooked);
          }}
        />
      </div>
      <div role="status">
        {looked === "working" && <p>{text.answer.working}</p>}
        {looked === "different" && <p className="error">{text.proof.otherDifferent}</p>}
        {looked !== null && typeof looked === "object" && (
          <>
            <p>{text.proof.otherSame}</p>
            <Proved proved={looked.proved} home={looked.work.plan.home} />
            <div className="buttons">
              <button type="button" onClick={() => onOpen(looked.work)}>
                {text.actions.open}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
