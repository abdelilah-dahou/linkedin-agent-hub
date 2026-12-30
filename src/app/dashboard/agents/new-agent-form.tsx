"use client";

import { useActionState } from "react";
import { Alert } from "@/components/alert";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { addAgent } from "./actions";

export function NewAgentForm({ endpoint }: { endpoint: string }) {
  const [state, action] = useActionState(addAgent, {});
  return (
    <section className="cm-card flex flex-col gap-4" aria-labelledby="new-agent">
      <h2 id="new-agent" className="cm-h3">
        Add an agent
      </h2>
      <form action={action} className="flex flex-col gap-4 sm:flex-row sm:items-end">
        <div className="cm-field flex-1">
          <label htmlFor="name">Name</label>
          <input id="name" name="name" className="cm-input" maxLength={60} required autoComplete="off" />
        </div>
        <div className="cm-field sm:w-44">
          <label htmlFor="client">App</label>
          <select id="client" name="client" className="cm-input" defaultValue="claude">
            <option value="claude">Claude Code</option>
            <option value="codex">Codex</option>
            <option value="antigravity">Antigravity</option>
            <option value="other">Other</option>
          </select>
        </div>
        <SubmitButton>Create token</SubmitButton>
      </form>
      {state.error && (
        <p className="cm-error" role="alert">
          {state.error}
        </p>
      )}
      {state.created && (
        <Alert
          tone="success"
          title={`Token for ${state.created.name}`}
          action={<CopyButton text={state.created.token} label="Copy token" />}
        >
          <p>Copy it now. For your safety, it is not shown again.</p>
          <p className="cm-code my-2" data-testid="new-token">
            {state.created.token}
          </p>
          <p>
            Give it to the agent as a bearer token for <span className="font-mono break-all">{endpoint}</span>. The
            README shows the setup for each app.
          </p>
        </Alert>
      )}
    </section>
  );
}
