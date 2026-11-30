import React from 'react';
import {getHighlightSegments} from '../patientSearch';

interface HighlightTextProps {
  text: string;
  query: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({text, query}) => {
  if (!query.trim()) return <>{text}</>;
  const segments = getHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.match ? (
          <mark
            key={idx}
            className="rounded-[2px] bg-amber-200/80 dark:bg-amber-500/30 text-slate-950 dark:text-amber-100 px-[1px]"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
};
