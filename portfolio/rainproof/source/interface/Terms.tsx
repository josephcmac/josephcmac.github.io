import { type ReactNode } from "react";
import { language, text } from "./text";

const page = `../../terms/index${language === "en" ? "" : `.${language}`}.html`;

/** A link to the terms of the website. It opens beside the planner, so that no plan is lost. */
export const TermsLink = ({ children }: { children: ReactNode }) => (
  <a href={page} target="_blank" rel="noopener">
    {children}
  </a>
);

/** What a user accepts, said where a plan is started. */
export function Accept() {
  const [before, after] = text.terms.accept.split("{terms}");
  return (
    <p className="notice">
      {before}
      <TermsLink>{text.terms.link}</TermsLink>
      {after}
    </p>
  );
}
