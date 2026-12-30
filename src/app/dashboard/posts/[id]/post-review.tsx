"use client";

import { useActionState, useState } from "react";
import { PostContent } from "@/components/post-content";
import { SubmitButton } from "@/components/submit-button";
import { type ActionState, approve, reject, saveEdit } from "../actions";

interface PostReviewProps {
  id: string;
  /** Fingerprint of the content shown here. The server refuses to act on any other version. */
  hash: string;
  content: { body: string; linkUrl: string | null; linkTitle: string | null };
  can: { approve: boolean; reject: boolean; edit: boolean };
}

function Reading({ id, hash }: { id: string; hash: string }) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="seenHash" value={hash} />
    </>
  );
}

function Problem({ state }: { state: ActionState }) {
  if (!state.error) return null;
  return (
    <p className="cm-error" role="alert">
      {state.error}
    </p>
  );
}

function EditForm({ id, hash, content, close }: PostReviewProps & { close: () => void }) {
  const [state, action] = useActionState(async (previous: ActionState, form: FormData) => {
    const next = await saveEdit(previous, form);
    if (!next.error) close();
    return next;
  }, {});
  return (
    <form
      className="flex flex-col gap-4"
      // Not `action={action}` alone: React clears such a form after every try, losing the owner's edit.
      onReset={(event) => event.preventDefault()}
      action={action}
    >
      <Reading id={id} hash={hash} />
      <div className="cm-field">
        <label htmlFor="text">Post</label>
        <textarea id="text" name="text" className="cm-input" rows={12} maxLength={3000} defaultValue={content.body} required />
      </div>
      <div className="cm-field">
        <label htmlFor="link_url">Link (optional)</label>
        <input id="link_url" name="link_url" type="url" className="cm-input" defaultValue={content.linkUrl ?? ""} />
      </div>
      <div className="cm-field">
        <label htmlFor="link_title">Link title</label>
        <input id="link_title" name="link_title" maxLength={200} className="cm-input" defaultValue={content.linkTitle ?? ""} />
      </div>
      <Problem state={state} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton>Save changes</SubmitButton>
        <button type="button" className="cm-btn cm-btn--secondary" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function RejectForm({ id, hash }: { id: string; hash: string }) {
  const [state, action] = useActionState(reject, {});
  return (
    <form action={action} className="flex flex-col gap-3 border-t border-line pt-4">
      <Reading id={id} hash={hash} />
      <div className="cm-field">
        <label htmlFor="note">What should change? The agent reads this.</label>
        <textarea id="note" name="note" className="cm-input" rows={3} maxLength={1000} required />
      </div>
      <Problem state={state} />
      <div>
        <SubmitButton variant="danger">Reject with this note</SubmitButton>
      </div>
    </form>
  );
}

/** Reading or editing, never both: Approve is only offered next to the exact text it approves. */
export function PostReview(props: PostReviewProps) {
  const { id, hash, content, can } = props;
  const [editing, setEditing] = useState(false);
  const [approval, approveAction] = useActionState(approve, {});
  if (editing) {
    return (
      <section className="cm-card">
        <EditForm {...props} close={() => setEditing(false)} />
      </section>
    );
  }
  return (
    <section className="cm-card flex flex-col gap-5">
      <PostContent {...content} />
      <Problem state={approval} />
      <div className="flex flex-wrap gap-2 empty:hidden">
        {can.approve && (
          <form action={approveAction}>
            <Reading id={id} hash={hash} />
            <SubmitButton>Approve this text</SubmitButton>
          </form>
        )}
        {can.edit && (
          <button type="button" className="cm-btn cm-btn--secondary" onClick={() => setEditing(true)}>
            Edit
          </button>
        )}
      </div>
      {can.reject && <RejectForm id={id} hash={hash} />}
    </section>
  );
}
