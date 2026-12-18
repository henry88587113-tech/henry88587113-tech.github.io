/* WebCodecs MP4 녹화용 PCM 캡처 AudioWorklet
   startAt(초) ~ endAt(초) 구간의 합성 오디오(목소리 + BGM + 동영상 원본 소리)를
   Float32Array 채널 2개로 모아 8192프레임 단위로 메인 스레드에 보냅니다. */
class PcmTapProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.active = false;
    this.startAt = Infinity;
    this.endAt = -Infinity;
    this.bufL = [];
    this.bufR = [];
    this.count = 0;
    this.port.onmessage = (e) => {
      const d = e.data || {};
      if (d.startAt != null) {
        this.startAt = Number(d.startAt) || 0;
        this.endAt = d.endAt != null ? Number(d.endAt) : Infinity;
        this.active = true;
      }
      if (d.flush) this.flush();
    };
  }

  flush() {
    if (!this.count) return;
    const l = new Float32Array(this.count);
    const r = new Float32Array(this.count);
    let off = 0;
    for (let i = 0; i < this.bufL.length; i++) {
      l.set(this.bufL[i], off);
      r.set(this.bufR[i], off);
      off += this.bufL[i].length;
    }
    this.bufL = [];
    this.bufR = [];
    this.count = 0;
    try {
      this.port.postMessage({ l, r }, [l.buffer, r.buffer]);
    } catch (_) {
      this.port.postMessage({ l, r });
    }
  }

  process(inputs) {
    const input = inputs[0];
    if (this.active && input && input.length) {
      const quantum = 128 / sampleRate;
      // render quantum(128프레임)이 캡처 구간과 겹치면 통째로 담습니다(최대 2.7ms 오차).
      if (currentTime + quantum > this.startAt && currentTime < this.endAt) {
        const a = input[0] ? new Float32Array(input[0]) : new Float32Array(input[0] ? input[0].length : 128);
        const b = input[1] ? new Float32Array(input[1]) : new Float32Array(a);
        this.bufL.push(a);
        this.bufR.push(b);
        this.count += a.length;
        if (this.count >= 8192) this.flush();
      }
    }
    return true;
  }
}

registerProcessor("pcm-tap", PcmTapProcessor);
