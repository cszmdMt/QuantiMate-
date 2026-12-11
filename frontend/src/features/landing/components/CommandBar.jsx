import { useEffect, useRef, useState } from 'react';

/**
 * Lebegő alsó parancssor. A `/` billentyű fókuszálja, Enterre a szöveget
 * a szülő értelmezi; az utolsó visszajelzés a sáv fölött jelenik meg.
 */
export default function CommandBar({ onCommand, feedback, disabled }) {
  const inputRef = useRef(null);
  const [value, setValue] = useState('');

  useEffect(() => {
    const handleKey = (event) => {
      const target = event.target;
      const typing = target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (event.key === '/' && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const submit = (event) => {
    event.preventDefault();
    const text = value.trim();
    if (!text || disabled) return;
    onCommand(text);
    setValue('');
  };

  return (
    <form className="qm-command" onSubmit={submit}>
      {feedback && (
        <p className="qm-command__feedback" key={feedback.id}>
          <span aria-hidden="true">›</span> {feedback.text}
        </p>
      )}
      <label className="qm-command__bar">
        <span className="qm-command__prompt" aria-hidden="true">
          ❯
        </span>
        <input
          ref={inputRef}
          className="qm-command__input"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') event.currentTarget.blur();
          }}
          placeholder="Online and listening. Type a command — press /"
          aria-label="Command"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
        />
        <kbd className="qm-command__kbd">/</kbd>
      </label>
    </form>
  );
}
