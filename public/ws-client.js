// Shared WebSocket wiring using KeshavSoft's ws-primitive-bindings:
// a declarative `bindings` list maps socket events / message types to named actions.
import { bindWs } from "./vendor/ws-primitive-bindings.min.js";

export const bindings = [
  { event: "open", action: "onOpen" },
  { event: "message", type: "state", action: "onState" },
  { event: "close", action: "onClose" },
];

export function connect({ onState, onStatus }) {
  const actions = {
    onOpen: () => onStatus("Live"),
    // bindWs passes the whole decoded message ({ type, payload }); the pages want the payload
    onState: (message) => onState(message.payload),
    onClose: () => {
      onStatus("Reconnecting…");
      setTimeout(() => connect({ onState, onStatus }), 2000); // auto-reconnect
    },
  };
  const protocol = location.protocol === "https:" ? "wss" : "ws";
  return bindWs(new WebSocket(`${protocol}://${location.host}/ws`), bindings, actions);
}
