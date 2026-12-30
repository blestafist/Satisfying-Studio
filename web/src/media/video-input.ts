import { ALL_FORMATS, AudioBufferSink, BlobSource, Input, UrlSource, VideoSampleSink } from 'mediabunny';
import type { InputAudioTrack, InputVideoTrack } from 'mediabunny';
import type { VideoInfo } from '../composition/video-source';

export type VideoInput = {
  input: Input;
  video: InputVideoTrack;
  audio: InputAudioTrack | null;
  duration: number;
  videoSink: VideoSampleSink;
  audioSink: AudioBufferSink | null;
};

/** Opens a source video with mediabunny: primary tracks, real duration and decoded-sample sinks. */
export async function openVideoInput(info: VideoInfo): Promise<VideoInput> {
  const input = new Input({
    source: info.blob ? new BlobSource(info.blob) : new UrlSource(info.url),
    formats: ALL_FORMATS,
  });
  try {
    const video = await input.getPrimaryVideoTrack();
    if (!video) throw new Error('videoTrackMissing');
    if (!(await video.canDecode())) throw new Error('videoDecodeUnsupported');
    const audio = await input.getPrimaryAudioTrack();
    const usableAudio = audio && (await audio.canDecode()) ? audio : null;
    const duration = await input.getDurationFromMetadata().catch(() => null) ?? await input.computeDuration();
    return {
      input,
      video,
      audio: usableAudio,
      duration,
      videoSink: new VideoSampleSink(video),
      audioSink: usableAudio ? new AudioBufferSink(usableAudio) : null,
    };
  } catch (cause) {
    input.dispose();
    throw cause;
  }
}
