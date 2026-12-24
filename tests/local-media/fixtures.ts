import type { Page } from "@playwright/test";

export async function fixtures(page: Page) {
  return page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 192;
    canvas.height = 108;
    const ctx = canvas.getContext("2d")!;
    const stream = canvas.captureStream(15);
    if (stream.getAudioTracks().length) throw Error();
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => chunks.push(event.data);
    const finished = new Promise<void>(resolve => { recorder.onstop = () => resolve(); });
    recorder.start();
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = "#075aa8";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#f4c44d";
      ctx.fillRect(4 + 4 * i, 25, 36, 60);
      await new Promise(resolve => setTimeout(resolve, 70));
    }
    recorder.stop();
    await finished;
    stream.getTracks().forEach(track => track.stop());
    return {
      image: Array.from(atob(canvas.toDataURL().split(",")[1]), c => c.charCodeAt(0)),
      video: Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())),
    };
  });
}
