interface PostContentProps {
  body: string;
  linkUrl: string | null;
  linkTitle: string | null;
}

/** A post exactly as it is stored: this is the text an approval covers. */
export function PostContent({ body, linkUrl, linkTitle }: PostContentProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="break-words whitespace-pre-wrap" data-testid="post-body">
        {body}
      </p>
      {linkUrl && (
        <div className="rounded-md border border-line bg-raised p-3">
          <p className="font-semibold break-words">{linkTitle}</p>
          <a href={linkUrl} target="_blank" rel="noreferrer" className="cm-link text-[13px] break-all">
            {linkUrl}
          </a>
        </div>
      )}
    </div>
  );
}
