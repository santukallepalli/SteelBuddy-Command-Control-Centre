import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

type StreamConnectionState = 'idle' | 'connecting' | 'reconnecting' | 'live';

interface LiveCameraStreamProps {
  whepUrl: string | null | undefined;
  fallback: ReactNode;
  className?: string;
  badgeClassName?: string;
  onLiveStateChange?: (isLive: boolean) => void;
}

const ICE_GATHER_TIMEOUT_MS = 600;
const DISCONNECT_GRACE_MS = 3000;
const RECONNECT_BACKOFF_MS = [3000, 6000, 10000] as const;

export function LiveCameraStream({
  whepUrl,
  fallback,
  className = '',
  badgeClassName = 'bottom-1.5 right-2',
  onLiveStateChange,
}: LiveCameraStreamProps) {
  const [isLive, setIsLive] = useState(false);
  const [connectionState, setConnectionState] = useState<StreamConnectionState>('idle');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const onLiveStateChangeRef = useRef(onLiveStateChange);

  useEffect(() => {
    onLiveStateChangeRef.current = onLiveStateChange;
  }, [onLiveStateChange]);

  const attachVideoElement = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && mediaStreamRef.current && el.srcObject !== mediaStreamRef.current) {
      el.srcObject = mediaStreamRef.current;
      void el.play().catch(() => {
        // Ignore browser autoplay rejection or teardown interruption on muted inline tiles
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let peerConnection: RTCPeerConnection | null = null;
    let sessionResourceUrl: string | null = null;
    let attemptAbortController: AbortController | null = null;
    let iceGatherTimeoutId: number | null = null;
    let disconnectTimerId: number | null = null;
    let reconnectTimerId: number | null = null;
    let reconnectAttempt = 0;

    const clearAttemptTimers = () => {
      if (iceGatherTimeoutId !== null) {
        window.clearTimeout(iceGatherTimeoutId);
        iceGatherTimeoutId = null;
      }
      if (disconnectTimerId !== null) {
        window.clearTimeout(disconnectTimerId);
        disconnectTimerId = null;
      }
    };

    const clearReconnectTimer = () => {
      if (reconnectTimerId !== null) {
        window.clearTimeout(reconnectTimerId);
        reconnectTimerId = null;
      }
    };

    const releaseConnection = (notifyFallback: boolean) => {
      clearAttemptTimers();
      if (attemptAbortController) {
        attemptAbortController.abort();
        attemptAbortController = null;
      }

      if (peerConnection) {
        peerConnection.ontrack = null;
        peerConnection.onconnectionstatechange = null;
        peerConnection.oniceconnectionstatechange = null;
        try {
          peerConnection.close();
        } catch {
          // Ignore close errors during teardown
        }
        peerConnection = null;
      }

      if (sessionResourceUrl) {
        const teardownUrl = sessionResourceUrl;
        sessionResourceUrl = null;
        void fetch(teardownUrl, { method: 'DELETE', keepalive: true }).catch(() => {
          // Best-effort WHEP session cleanup
        });
      }

      if (mediaStreamRef.current) {
        for (const track of mediaStreamRef.current.getTracks()) {
          try {
            track.stop();
          } catch {
            // Ignore stop errors
          }
        }
        mediaStreamRef.current = null;
      }

      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      if (notifyFallback) {
        setIsLive(false);
        onLiveStateChangeRef.current?.(false);
      }
    };

    setIsLive(false);
    setConnectionState(
      whepUrl && typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined'
        ? 'connecting'
        : 'idle'
    );
    onLiveStateChangeRef.current?.(false);

    if (!whepUrl || typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') {
      return () => {
        cancelled = true;
        clearReconnectTimer();
        releaseConnection(false);
      };
    }

    const scheduleReconnect = () => {
      if (cancelled || !whepUrl || reconnectTimerId !== null) {
        return;
      }
      setConnectionState('reconnecting');
      const delayMs =
        RECONNECT_BACKOFF_MS[Math.min(reconnectAttempt, RECONNECT_BACKOFF_MS.length - 1)];
      reconnectAttempt += 1;
      reconnectTimerId = window.setTimeout(() => {
        reconnectTimerId = null;
        if (!cancelled) {
          void connectWhep();
        }
      }, delayMs);
    };

    const connectWhep = async () => {
      if (cancelled) {
        return;
      }
      clearReconnectTimer();
      releaseConnection(false);
      setConnectionState(reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

      const currentAbort = new AbortController();
      attemptAbortController = currentAbort;

      try {
        const pc = new RTCPeerConnection();
        peerConnection = pc;

        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });

        const handleDisconnectAndRetry = () => {
          if (!cancelled && peerConnection === pc) {
            releaseConnection(true);
            scheduleReconnect();
          }
        };

        pc.ontrack = (event) => {
          if (cancelled || peerConnection !== pc) {
            return;
          }

          let stream = event.streams[0] ?? mediaStreamRef.current;
          if (!stream) {
            stream = new MediaStream();
          }
          if (!stream.getTracks().includes(event.track)) {
            stream.addTrack(event.track);
          }
          mediaStreamRef.current = stream;

          event.track.addEventListener(
            'ended',
            () => {
              if (
                !cancelled &&
                peerConnection === pc &&
                mediaStreamRef.current?.getVideoTracks().every((t) => t.readyState === 'ended')
              ) {
                handleDisconnectAndRetry();
              }
            },
            { once: true }
          );

          if (event.track.kind === 'video' || stream.getVideoTracks().length > 0) {
            if (videoRef.current && videoRef.current.srcObject !== stream) {
              videoRef.current.srcObject = stream;
              void videoRef.current.play().catch(() => {
                // Handled by autoPlay muted playsInline
              });
            }
            reconnectAttempt = 0;
            setIsLive(true);
            setConnectionState('live');
            onLiveStateChangeRef.current?.(true);
          }
        };

        pc.onconnectionstatechange = () => {
          if (cancelled || peerConnection !== pc) {
            return;
          }
          if (pc.connectionState === 'connected') {
            reconnectAttempt = 0;
            if (disconnectTimerId !== null) {
              window.clearTimeout(disconnectTimerId);
              disconnectTimerId = null;
            }
            return;
          }
          if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
            handleDisconnectAndRetry();
            return;
          }
          if (pc.connectionState === 'disconnected' && disconnectTimerId === null) {
            disconnectTimerId = window.setTimeout(() => {
              if (
                !cancelled &&
                peerConnection === pc &&
                (pc.connectionState === 'disconnected' || pc.connectionState === 'failed')
              ) {
                handleDisconnectAndRetry();
              }
            }, DISCONNECT_GRACE_MS);
          }
        };

        pc.oniceconnectionstatechange = () => {
          if (
            !cancelled &&
            peerConnection === pc &&
            (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed')
          ) {
            handleDisconnectAndRetry();
          }
        };

        const offer = await pc.createOffer();
        if (cancelled || peerConnection !== pc || currentAbort.signal.aborted) {
          return;
        }
        await pc.setLocalDescription(offer);
        if (cancelled || peerConnection !== pc || currentAbort.signal.aborted) {
          return;
        }

        await new Promise<void>((resolve) => {
          if (cancelled || peerConnection !== pc || pc.iceGatheringState === 'complete') {
            resolve();
            return;
          }
          const handleGatheringChange = () => {
            if (pc.iceGatheringState === 'complete' || cancelled || peerConnection !== pc) {
              if (iceGatherTimeoutId !== null) {
                window.clearTimeout(iceGatherTimeoutId);
                iceGatherTimeoutId = null;
              }
              pc.removeEventListener('icegatheringstatechange', handleGatheringChange);
              resolve();
            }
          };
          pc.addEventListener('icegatheringstatechange', handleGatheringChange);
          iceGatherTimeoutId = window.setTimeout(() => {
            iceGatherTimeoutId = null;
            pc.removeEventListener('icegatheringstatechange', handleGatheringChange);
            resolve();
          }, ICE_GATHER_TIMEOUT_MS);
        });

        const offerSdp = pc.localDescription?.sdp ?? offer.sdp;
        if (!offerSdp || cancelled || peerConnection !== pc || currentAbort.signal.aborted) {
          return;
        }

        const response = await fetch(whepUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/sdp',
          },
          body: offerSdp,
          signal: currentAbort.signal,
        });

        if (!response.ok || cancelled || peerConnection !== pc) {
          if (!cancelled && peerConnection === pc) {
            releaseConnection(true);
            scheduleReconnect();
          }
          return;
        }

        try {
          const location = response.headers.get('Location');
          if (location) {
            const resolvedWhepUrl = new URL(whepUrl, window.location.origin).toString();
            sessionResourceUrl = new URL(location, resolvedWhepUrl).toString();
          }
        } catch {
          // Optional WHEP Location header unavailable or unexposed
        }

        const answerSdp = await response.text();
        if (!answerSdp || cancelled || peerConnection !== pc) {
          if (!cancelled && peerConnection === pc) {
            releaseConnection(true);
            scheduleReconnect();
          }
          return;
        }

        await pc.setRemoteDescription({
          type: 'answer',
          sdp: answerSdp,
        });
      } catch {
        if (!cancelled && !currentAbort.signal.aborted) {
          releaseConnection(true);
          scheduleReconnect();
        }
      }
    };

    void connectWhep();

    return () => {
      cancelled = true;
      clearReconnectTimer();
      releaseConnection(false);
    };
  }, [whepUrl]);

  return (
    <div className={`h-full w-full overflow-hidden ${className || 'relative'}`}>
      {isLive ? (
        <>
          <video
            ref={attachVideoElement}
            autoPlay
            muted
            playsInline
            className="pointer-events-none h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0D243C]/70 via-transparent to-[#0D243C]/85" />
        </>
      ) : (
        <div className="relative h-full w-full">
          {fallback}
          {connectionState === 'connecting' && (
            <span
              className={`pointer-events-none absolute z-[5] inline-flex items-center gap-1 rounded-full border border-[#005B9F]/60 bg-[#005B9F]/25 px-2 py-0.5 font-mono-telemetry text-[9px] font-semibold text-sky-100 backdrop-blur-[2px] ${badgeClassName}`}
            >
              <Loader2 className="h-2.5 w-2.5 animate-spin text-sky-300" />
              Connecting&hellip;
            </span>
          )}
          {connectionState === 'reconnecting' && (
            <span
              className={`pointer-events-none absolute z-[5] inline-flex items-center gap-1 rounded-full border border-[#D97706]/65 bg-[#D97706]/25 px-2 py-0.5 font-mono-telemetry text-[9px] font-semibold text-amber-200 backdrop-blur-[2px] ${badgeClassName}`}
            >
              <RefreshCw className="h-2.5 w-2.5 animate-spin text-amber-300" />
              Reconnecting&hellip;
            </span>
          )}
        </div>
      )}
    </div>
  );
}
