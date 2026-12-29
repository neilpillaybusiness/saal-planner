import { ChatCircleIcon } from '@phosphor-icons/react';
import { closeAsk, openAsk, useAsk } from '@/ai/ask';
import { useAi } from '@/ai/config';
import './ask.css';

/** Only there for somebody who has connected an AI. */
export function AskButton({ inline }: { inline?: boolean }) {
  const on = !!useAi().config; const open = useAsk((s) => s.open); if (!on) return null;
  return <button type="button" className={`btn ask-on ${inline ? 'ask-inline' : 'ask-float'}`} aria-expanded={open} title="Ask AI about this page (A)" onClick={() => (open ? closeAsk() : openAsk())}><ChatCircleIcon size={18} weight="fill" aria-hidden />Ask AI</button>;
}
