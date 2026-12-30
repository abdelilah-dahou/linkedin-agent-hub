import { Alert } from "@/components/alert";
import { ConfirmButton } from "@/components/confirm-button";
import { formatTime } from "@/components/format";
import type { posts } from "@/server/db/schema";
import { postUrl } from "@/server/linkedin/posts";
import { publish, resolve } from "../actions";

type Post = typeof posts.$inferSelect;

function PublishButton({ id, hash, label }: { id: string; hash: string; label: string }) {
  return (
    <ConfirmButton
      label={label}
      title="Publish this post?"
      action={publish}
      fields={{ id, seenHash: hash }}
      variant="primary"
    >
      It goes on your LinkedIn profile now, and anyone can see it. This app cannot take it back.
    </ConfirmButton>
  );
}

/** Where the post stands on its way to LinkedIn, and the one next step for the owner. */
export function PublishStatus({ post, status, hash }: { post: Post; status: Post["status"]; hash: string }) {
  if (status === "approved") {
    const button = <PublishButton id={post.id} hash={hash} label="Publish to LinkedIn" />;
    return (
      <Alert tone="success" title="You approved this text" action={button}>
        If anything in it changes, it needs your approval again.
      </Alert>
    );
  }
  if (status === "failed") {
    return (
      <Alert
        tone="danger"
        title="This post was not published"
        action={<PublishButton id={post.id} hash={hash} label="Try again" />}
      >
        <span className="break-words">{post.error ?? "LinkedIn refused the post."}</span>
      </Alert>
    );
  }
  if (status === "publishing") {
    return (
      <Alert tone="info" title="This post is being published">
        Reload this page in a moment to see the result.
      </Alert>
    );
  }
  if (status === "unknown") {
    return (
      <Alert
        tone="warning"
        title="This post may be on LinkedIn"
        action={
          <>
            <ConfirmButton
              label="It is on LinkedIn"
              title="Mark as published?"
              action={resolve}
              fields={{ id: post.id, online: "yes" }}
              variant="secondary"
            >
              Choose this if you can see the post on your profile.
            </ConfirmButton>
            <ConfirmButton
              label="It is not there"
              title="Allow another try?"
              action={resolve}
              fields={{ id: post.id, online: "no" }}
              variant="secondary"
            >
              Choose this only if you looked at your profile and the post is not there. You can then publish it again.
            </ConfirmButton>
          </>
        }
      >
        We sent it, but LinkedIn did not give a clear answer. To avoid posting twice, we will not try again on our own.
        Look at the recent posts on your profile, then tell us.
      </Alert>
    );
  }
  if (status !== "published") return null;
  const url = postUrl(post.linkedinPostUrn);
  const link = url && (
    <a href={url} target="_blank" rel="noreferrer" className="cm-btn cm-btn--secondary">
      See it on LinkedIn
    </a>
  );
  return (
    <Alert tone="success" title="This post is on LinkedIn" action={link}>
      {post.publishedAt && `Published ${formatTime(post.publishedAt)}.`}
    </Alert>
  );
}
