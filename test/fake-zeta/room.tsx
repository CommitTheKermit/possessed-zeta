/**
 * 제타 채팅 화면의 흉내. 확장 프로그램이 기대는 구조만 같게 만들었다(2026-12-21 판 기준):
 * React, 가상 목록, 아래가 0 인 스크롤, 옆으로 나란한 다시 뽑은 답, 비제어 입력창.
 */
import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

type Content = { side: 'left' | 'right' | 'narrator'; who?: string; text: string };
type Message = { id: number; answers: Content[][]; active: number };

const FACE = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#8a6fb0"/></svg>');
const message = (id: number, ...answers: Content[][]): Message => ({ id, answers, active: 0 });

const early = Array.from({ length: 40 }, (_, i) =>
  message(i + 1, [
    i % 2
      ? { side: 'right', who: 'Guest', text: `*고개를 끄덕인다* 앞선 말 ${i}` }
      : { side: 'left', who: '이브', text: `*창밖을 본다* 앞선 말 ${i}` },
  ]),
);
const rooms: Record<string, Message[]> = {
  a: [
    ...early,
    message(98, [{ side: 'right', who: 'Guest', text: '*손을 내민다* 같이 가자.' }]),
    message(
      99,
      [
        { side: 'narrator', text: '빗소리가 골목을 채운다.' },
        { side: 'left', who: '이브', text: '*내민 손을 잠시 바라본다* 늦었어. 많이.' },
        { side: 'narrator', text: '이브는 우산을 조금 기울인다.' },
      ],
      [{ side: 'left', who: '카이', text: '*다시 뽑은 답* 비켜.' }],
    ),
  ],
  b: [message(1, [{ side: 'left', who: '로웰', text: '어서 와.' }])],
  c: [
    message(1, [{ side: 'right', who: 'Guest', text: '울타리 쪽을 살핀다' }]),
    message(2, [
      { side: 'left', who: '마르티나 페르나', text: '*땀을 닦는다* 어머, 사람이네.' },
      { side: 'left', who: '리나 페르나', text: '*눈을 가늘게 뜬다* 엄마, 말 걸지 마.' },
    ]),
  ],
};

const Stars = ({ text }: { text: string }) => (
  <p className="chat whitespace-pre-wrap text-white">
    {text.split(/(\*[^*]+\*)/).map((part, i) => (part.startsWith('*') ? <em key={i}>{part.slice(1, -1)}</em> : part))}
  </p>
);

function Row({ content: { side, who, text } }: { content: Content }) {
  if (side === 'narrator')
    return (
      <div className="flex flex-row items-start px-2 py-3">
        <div className="narrator flex flex-row gap-2 p-2 message-context-menu-trigger">
          <svg className="size-4" viewBox="0 0 16 16"><path d="M2 4h12M2 8h12M2 12h7" stroke="currentColor" /></svg>
          <Stars text={text} />
        </div>
      </div>
    );
  const bubble = <div className={`bubble ${side} message-context-menu-trigger`}><Stars text={text} /></div>;
  const face = <img src={FACE} className="size-8" alt="" />;
  const name = <span className="caption1">{who}</span>;
  return side === 'right' ? (
    <div className="ml-auto flex flex-row items-start gap-1.5 py-2 pr-2">
      <div className="flex flex-col items-end gap-1">{name}{bubble}</div>
      {face}
    </div>
  ) : (
    <div className="flex flex-row items-start gap-1.5 py-2 pl-2">
      {face}
      <div className="flex flex-col gap-1"><div className="flex flex-row items-center">{name}</div>{bubble}</div>
    </div>
  );
}

/** 제타의 스냅샷 칸은 남는 폭을 다 차지하고, 모자라면 스스로 글자를 두 줄로 쌓는다. */
function stackWhenNarrow(box: HTMLDivElement | null) {
  if (!box) return;
  const observer = new ResizeObserver(() => {
    box.removeAttribute('data-stacked');
    box.toggleAttribute('data-stacked', box.scrollWidth > box.clientWidth);
  });
  observer.observe(box);
  observer.observe(box.firstElementChild!);
  return () => observer.disconnect();
}

function LastMessage({ message, onSwipe }: { message: Message; onSwipe: () => void }) {
  return (
    <div className="relative flex flex-col">
      <div className="slides">
        <div className="track" style={{ transform: `translateX(${-100 * message.active}%)` }}>
          {message.answers.map((contents, i) => (
            <div className="slide" key={i}>{contents.map((content, j) => <Row key={j} content={content} />)}</div>
          ))}
        </div>
      </div>
      <div className="flex flex-row items-center gap-1.5 px-2 py-1">
        <div ref={stackWhenNarrow} className="group flex min-w-0 flex-1">
          <button className="snapshot"><span><span className="caption1">스냅샷</span><small>15피스</small></span></button>
        </div>
        <div className="ml-auto flex flex-row items-center gap-1.5">
          {['Report message', 'Edit message', 'Regenerate with a request'].map((label) => (
            <button key={label} aria-label={label} className="tool" />
          ))}
          <button aria-label="Next answer" className="tool" onClick={onSwipe}>↻</button>
        </div>
      </div>
    </div>
  );
}

const sent: string[] = [];
let draft = '';

function Room() {
  const [room, setRoom] = useState('a');
  const [messages, setMessages] = useState(rooms.a!);
  const [reply, setReply] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const view = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const count = messages.length + (reply === null ? 0 : 1);
  const list = useVirtualizer({
    count,
    getScrollElement: () => view.current,
    estimateSize: () => 80,
    getItemKey: (i) => messages[i]?.id ?? 'streaming',
    overscan: 3,
    observeElementOffset: (instance, report) => {
      const element = instance.scrollElement!;
      const tell = () => report(Math.max(0, instance.getTotalSize() - element.clientHeight + element.scrollTop), false);
      tell();
      element.addEventListener('scroll', tell);
      return () => element.removeEventListener('scroll', tell);
    },
    scrollToFn: () => {},
  });
  const swipe = () =>
    setMessages((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, active: (m.active + 1) % m.answers.length } : m)));
  const send = () => {
    sent.push(draft);
    draft = '';
    input.current!.value = '';
    redraw((n) => n + 1);
  };
  Object.assign(window, {
    fake: {
      sent,
      draft: () => draft,
      go: (to: string) => flushSync(() => { setRoom(to); setMessages(rooms[to]!); }),
      stream: (text: string | null) => flushSync(() => setReply(text)),
      add: (text: string) =>
        flushSync(() => {
          setReply(null);
          setMessages((all) => [...all, message(all.length + 100, [{ side: 'left', who: '이브', text }])]);
        }),
    },
  });
  return (
    <main>
      <div ref={view} key={room} role="log" aria-label="Chat messages" className="flex flex-col-reverse overflow-y-auto">
        <div className="relative mb-auto w-full shrink-0" style={{ height: list.getTotalSize() }}>
          {list.getVirtualItems().map(({ index, key, start }) => (
            <div
              key={key} ref={list.measureElement} data-index={index} data-key={key}
              className="absolute top-0 left-0 flex w-full flex-col" style={{ transform: `translateY(${start}px)` }}
            >
              {index === messages.length ? (
                <div data-streaming-reply><Row content={{ side: 'left', who: '이브', text: reply ?? '' }} /></div>
              ) : index === messages.length - 1 && reply === null ? (
                <LastMessage message={messages[index]!} onSwipe={swipe} />
              ) : (
                <div className="relative flex flex-col">
                  {messages[index]!.answers[messages[index]!.active]!.map((content, i) => <Row key={i} content={content} />)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div data-testid="chat-bottom-dock">
        <div className="relative flex flex-row items-end gap-1.5 p-2">
          <button className="round">+</button>
          <div data-testid="composer-input-box">
            <textarea
              ref={input} name="message" rows={1} placeholder="메시지 보내기" defaultValue={draft}
              onChange={(e) => { draft = e.target.value; redraw((n) => n + 1); }}
            />
            <button data-testid="chat-send-button" disabled={draft === ''} onClick={send}>보내기</button>
          </div>
        </div>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Room />);
