import { useCallback, useEffect, useRef, useState } from "react";
import { type Kept, type Shelf, deleteFile, files, openFile } from "./api";
import example from "./example.json";
import { type Work, newWork, tidyPlan, withNames } from "./plan";
import { Accept } from "./Terms";
import { downloadPlan, workFrom } from "./plan-file";
import { template, templateNames } from "./templates";
import { fill, longDay, text, today, word } from "./text";

type Props = {
  /** The file of the plan that is open now. */
  current: string | null;
  onOpen: (work: Work, kept: Kept | null) => void;
  /** An example: it is not kept, and it says so until the person changes it. */
  onExample: (work: Work) => void;
  /** A plan that was read from a file of the user's. */
  onFile: (work: Work) => void;
  /** Opens the four questions that make a plan. */
  onAsk: () => void;
  /** Opens an empty plan, with its first form open. */
  onFresh: () => void;
  onDeleted: (file: string) => void;
};

/** A plan file is small. Anything much larger is not one. */
const largest = 4 * 1024 * 1024;

/** Ana's plan, with the words of the example in the language of the page. */
function anasPlan(): Work {
  const words = text.example.words;
  const translated = new Map(
    Object.entries({
      "A steady job": words.steady,
      "Freelance work": words.freelance,
      "Freelance work, with a loan": words.withLoan,
      "Freelance work, with her aunt's help": words.withAunt,
      "The client does not pay": words.noPay,
      "The client pays": words.pays,
      "Invented for the example": words.source,
      "A loan": words.loan,
      "Help from her aunt": words.auntHelp,
      "Rent and food": words.rent,
      "The client's payment": words.payment,
      Wages: words.wages,
      "Her aunt": words.aunt,
    }),
  );
  const local: unknown = JSON.parse(JSON.stringify(example), (_, value: unknown) =>
    typeof value === "string" ? (translated.get(value) ?? value) : value,
  );
  const plan = withNames(tidyPlan(local), (next) => text.example[next.kind]);
  return newWork(plan, text.start.example);
}

/** The user's plans, and ways to start a new one. */
export function Start({ current, onOpen, onExample, onFile, onAsk, onFresh, onDeleted }: Props) {
  const [shelf, setShelf] = useState<(Shelf & { kept: boolean }) | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  /** The file that the user is about to delete. */
  const [going, setGoing] = useState<string | null>(null);
  const chooser = useRef<HTMLInputElement>(null);

  const look = useCallback(async () => {
    const result = await files();
    if (result.ok) setShelf(result.answer);
    else setTrouble(word(text.errors, result.problem.code));
  }, []);
  useEffect(() => void look(), [look]);

  const nameOf = (name: string) => name || text.start.unnamed;
  const cannotOpen = (name: string) => setTrouble(fill(text.start.cannotOpen, { name: nameOf(name) }));
  const open = async (file: string, name: string) => {
    const result = await openFile(file);
    try {
      if (!result.ok) throw new Error(result.problem.code);
      const { saved, ...kept } = result.answer;
      onOpen(workFrom(saved), kept);
    } catch {
      cannotOpen(name);
    }
  };
  const copy = async (file: string, name: string) => {
    const result = await openFile(file);
    if (result.ok) downloadPlan(file, result.answer.saved);
    else cannotOpen(name);
  };
  const read = async (chosen: File) => {
    setTrouble(null);
    try {
      if (chosen.size > largest) throw new Error("too-large");
      onFile(workFrom(JSON.parse(await chosen.text())));
    } catch {
      cannotOpen(chosen.name);
    }
  };
  const remove = async (file: string) => {
    const result = await deleteFile(file);
    setGoing(null);
    if (result.ok) onDeleted(file);
    else setTrouble(word(text.errors, result.problem.code));
    await look();
  };

  const plans = shelf?.files ?? [];
  return (
    <>
      {trouble && (
        <p role="alert" className="error">
          {trouble}
        </p>
      )}
      {shelf && !shelf.kept && <p className="notice">{text.start.notKept}</p>}
      {plans.length > 0 && (
        <section className="panel" aria-labelledby="plans-title">
          <h2 id="plans-title">{text.start.title}</h2>
          <ul className="plans">
            {plans.map(({ file, name, day, complete }) => (
              <li key={file}>
                <button
                  type="button"
                  className="row"
                  aria-current={file === current || undefined}
                  onClick={() => void open(file, name)}
                >
                  <strong>{nameOf(name)}</strong>
                  <span className="soft">
                    {fill(text.start.changed, { day: longDay(day) })}
                    {!complete && `${text.punctuation.sentences}${text.start.unfinished}`}
                  </span>
                </button>
                {going === file ? (
                  <div className="sure" role="alertdialog" aria-labelledby={`sure-${file}`}>
                    <p id={`sure-${file}`}>{fill(text.start.sure, { name: nameOf(name) })}</p>
                    <div className="buttons">
                      <button type="button" autoFocus onClick={() => setGoing(null)}>
                        {text.actions.keep}
                      </button>
                      <button type="button" className="danger" onClick={() => void remove(file)}>
                        {text.actions.yesDelete}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="buttons">
                    <button
                      type="button"
                      aria-label={fill(text.punctuation.labelled, { name: text.start.copy, value: nameOf(name) })}
                      onClick={() => void copy(file, name)}
                    >
                      {text.start.copy}
                    </button>
                    <button
                      type="button"
                      className="danger"
                      aria-label={fill(text.punctuation.labelled, { name: text.actions.delete, value: nameOf(name) })}
                      onClick={() => setGoing(file)}
                    >
                      {text.actions.delete}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {shelf?.kept && <small>{text.start.folder}</small>}
        </section>
      )}
      <section className="panel" aria-labelledby="new-title">
        <h2 id="new-title">{text.start.hello}</h2>
        <div className="buttons">
          <button type="button" className="strong" onClick={onAsk}>
            {text.start.make}
          </button>
          <button type="button" onClick={() => onExample(anasPlan())}>
            {text.start.look}
          </button>
          <button type="button" className="small plain" data-start="empty" onClick={onFresh}>
            {text.start.empty}
          </button>
        </div>
        <p className="soft">{text.start.private}</p>
        <Accept />
      </section>
      <section className="panel" aria-labelledby="examples-title">
        <h3 id="examples-title">{text.start.templates}</h3>
        <p className="soft">{text.start.templatesDetail}</p>
        <ul className="templates">
          {templateNames.map((name) => {
            const { name: title, about } = text.templates[name];
            return (
              <li key={name}>
                <button type="button" onClick={() => onExample(template(name, text.templates, today()))}>
                  <strong>{title}</strong>
                  <span className="soft">{about}</span>
                </button>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => onExample(anasPlan())}>
              <strong>{text.start.example}</strong>
              <span className="soft">{text.start.exampleDetail}</span>
            </button>
          </li>
        </ul>
      </section>
      <section className="open-file">
        <div className="buttons">
          <button type="button" className="small" onClick={() => chooser.current?.click()}>
            {text.start.openFile}
          </button>
          <input
            ref={chooser}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const [chosen] = e.target.files ?? [];
              // The same file can be chosen again.
              e.target.value = "";
              if (chosen) void read(chosen);
            }}
          />
        </div>
        <small>{text.start.openFileDetail}</small>
      </section>
    </>
  );
}
