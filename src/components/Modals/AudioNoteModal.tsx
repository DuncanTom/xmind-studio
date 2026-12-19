import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2, Upload, X } from 'lucide-react';
import type { TopicAudioNote } from '../../types/mindmap';
import { uid } from '../../utils/ids';

interface AudioNoteModalProps {
  notes: TopicAudioNote[];
  onAdd: (audio: TopicAudioNote) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

export const AudioNoteModal: React.FC<AudioNoteModalProps> = ({ notes, onAdd, onRemove, onClose }) => {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is not available in this browser context. You can upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          onAdd({
            id: uid('aud'),
            name: `Voice Note ${new Date().toLocaleTimeString()}`,
            durationSec: seconds,
            mimeType: blob.type,
            dataUrl: String(reader.result),
            createdAt: new Date().toISOString(),
          });
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start();
      setSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError('Microphone permission denied or unavailable. Upload an audio clip below instead.');
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setRecording(false);
    recorderRef.current?.stop();
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onAdd({
        id: uid('aud'),
        name: file.name,
        durationSec: 0,
        mimeType: file.type || 'audio/mpeg',
        dataUrl: String(reader.result),
        createdAt: new Date().toISOString(),
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2><Mic size={17} /> Audio Notes</h2>
          <button className="tb-btn icon-only" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 14, borderRadius: 10, background: 'var(--chrome-surface)', border: '1px solid var(--chrome-border)' }}>
            {recording ? (
              <button className="btn danger" onClick={stopRecording}>
                <Square size={14} /> Stop ({seconds}s)
              </button>
            ) : (
              <button className="btn primary" onClick={startRecording}>
                <Mic size={14} /> Record Voice Note
              </button>
            )}
            <button className="btn" onClick={() => fileRef.current?.click()}>
              <Upload size={14} /> Upload Audio File
            </button>
            <input ref={fileRef} type="file" accept="audio/*" hidden onChange={handleUpload} />
          </div>

          {error && (
            <div style={{ fontSize: 12, padding: 10, borderRadius: 8, background: 'rgba(217,119,6,0.1)', color: '#B45309', border: '1px solid rgba(217,119,6,0.28)' }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="insp-title">Attached Clips ({notes.length})</div>
            {notes.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--chrome-muted)' }}>No audio notes attached to this topic yet.</div>
            ) : (
              notes.map((n) => (
                <div key={n.id} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--chrome-border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5, fontWeight: 600 }}>
                    <span>{n.name}</span>
                    <button className="sheet-action" onClick={() => onRemove(n.id)}><Trash2 size={13} /></button>
                  </div>
                  <audio controls src={n.dataUrl} style={{ width: '100%', height: 32 }} />
                </div>
              ))
            )}
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
