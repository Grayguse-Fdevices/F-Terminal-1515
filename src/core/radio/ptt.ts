/** Serial control lines for radio PTT. AIOC (firmware default): PTT1 = DTR asserted while RTS is low. Digirig and most USB-serial PTT: RTS. */
export const pttSignals = (mode: 'aioc' | 'rts' | undefined, on: boolean) =>
  mode === 'rts' ? { requestToSend: on, dataTerminalReady: false } : { dataTerminalReady: on, requestToSend: false };
