// 同步通知。规则层只更新对局，浏览器入口负责渲染和传输。
const events = new EventTarget();
export function emit(type, detail) {
  events.dispatchEvent(new CustomEvent(type, { detail }));
}
export function on(type, handler) {
  const listener = (event) => handler(event.detail);
  events.addEventListener(type, listener);
  return () => events.removeEventListener(type, listener);
}
