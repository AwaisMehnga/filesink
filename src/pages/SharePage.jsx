import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import gsap from 'gsap';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  File,
  Files,
  Link2,
  Loader2,
  MessageSquare,
  Power,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Wifi,
  X,
} from 'lucide-react';

const QrScanner = lazy(() => import('../components/QrScanner'));
import {
  formatEta,
  formatSize,
  formatSpeed,
  getSavedRoomRole,
  useSecureP2PLink,
} from '../hooks/useSecureP2PLink';
import { formatRoomCode, normalizeRoomCode } from '../utils/crypto';

const FRIENDLY_STATUS = {
  Idle: 'Not connected',
  'Creating Room': 'Creating room...',
  'Awaiting Peer': 'Waiting for other device',
  Joining: 'Joining room...',
  Connecting: 'Connecting...',
  Reconnecting: 'Reconnecting...',
  Connected: 'Connected',
  Disconnected: 'Disconnected',
  Expired: 'Code expired',
  Failed: 'Connection failed',
};

export default function SharePage() {
  const [searchParams] = useSearchParams();
  const link = useSecureP2PLink();

  const initialCode = normalizeRoomCode(searchParams.get('code') || '');
  const savedRole = initialCode ? getSavedRoomRole(initialCode) : '';
  const [activeTab, setActiveTab] = useState(
    initialCode && savedRole !== 'host' ? 'join' : 'host',
  );
  const [joinInput, setJoinInput] = useState(initialCode ? formatRoomCode(initialCode) : '');
  const [copiedKey, setCopiedKey] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [isScanningQr, setIsScanningQr] = useState(false);

  const fileInputRef = useRef(null);
  const panelRef = useRef(null);
  const initTriggeredRef = useRef(false);

  useEffect(() => {
    if (initTriggeredRef.current) return;
    initTriggeredRef.current = true;

    if (initialCode.length === 6) {
      if (savedRole === 'host') {
        link.resumeHostRoom(initialCode);
      } else {
        link.joinRoom(initialCode);
      }
    } else {
      link.createRoom();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!panelRef.current) return;
    gsap.fromTo(
      panelRef.current,
      { y: 12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.3, ease: 'power3.out', clearProps: 'transform,opacity' },
    );
  }, [link.isConnected]);

  const copyText = async (value, key) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? '' : prev)), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts.
    }
  };

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    link.joinRoom(joinInput);
  };

  const handleJoinInputChange = (e) => {
    const clean = normalizeRoomCode(e.target.value);
    setJoinInput(formatRoomCode(clean));
    if (link.error) link.setError('');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      link.addSelectedFiles(e.dataTransfer.files);
    }
  };

  const handleSendText = (e) => {
    e.preventDefault();
    if (link.sendTextMessage(textDraft)) {
      setTextDraft('');
    }
  };

  const handleDownloadAll = () => {
    link.receivedFiles.forEach((file, idx) => {
      setTimeout(() => {
        const a = document.createElement('a');
        a.href = file.url;
        a.download = file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }, idx * 150);
    });
  };

  const isBusy =
    link.connectionStatus === 'Creating Room' ||
    link.connectionStatus === 'Joining' ||
    link.connectionStatus === 'Connecting' ||
    link.connectionStatus === 'Reconnecting';

  const statusLabel = FRIENDLY_STATUS[link.connectionStatus] || link.connectionStatus;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10">
      {/* Clean Workspace Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-black pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-black sm:text-4xl">
            {link.isConnected ? 'Ready to Share' : 'Connect Your Devices'}
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {link.isConnected
              ? 'Send files or messages directly between your connected devices.'
              : 'Pair two devices with a QR code or 6-character code.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-2 border border-black px-3.5 py-2 text-xs font-semibold ${
              link.isConnected ? 'bg-black text-white' : 'bg-white text-black'
            }`}
          >
            {isBusy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : link.isConnected ? (
              <CheckCircle2 size={14} />
            ) : (
              <span className="inline-block h-2 w-2 bg-black animate-pulse" />
            )}
            <span>{statusLabel}</span>
          </div>

          {link.connectionPath && link.isConnected && (
            <span className="border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700">
              {link.connectionPath}
            </span>
          )}

          {(link.isConnected || link.connectionStatus === 'Awaiting Peer' || isBusy) && (
            <button
              type="button"
              onClick={link.disconnect}
              className="inline-flex items-center gap-1.5 border border-black bg-white px-3.5 py-2 text-xs font-semibold text-black transition-colors hover:bg-black hover:text-white"
            >
              <Power size={13} />
              <span>Disconnect</span>
            </button>
          )}
        </div>
      </div>

      {/* Friendly Error Banner */}
      {link.error && (
        <div className="mb-6 flex items-start justify-between gap-3 border border-black bg-zinc-100 px-4 py-3.5 text-sm text-black box-shadow-hard-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <span>{link.error}</span>
          </div>
          <button
            type="button"
            onClick={() => link.setError('')}
            className="border border-black bg-white p-1 text-black hover:bg-black hover:text-white"
            aria-label="Dismiss message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Main Content */}
      <div ref={panelRef}>
        {!link.isConnected ? (
          <div className="mx-auto w-full max-w-xl">
            {/* Clean Mode Tabs */}
            <div className="grid grid-cols-2 border-t border-x border-black bg-white">
              {[
                { id: 'host', label: 'Create Room' },
                { id: 'join', label: 'Join Room' },
              ].map((tab, idx) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      link.setError('');
                    }}
                    className={`px-4 py-3.5 text-sm font-semibold transition-colors ${
                      idx === 0 ? 'border-r border-black' : ''
                    } ${active ? 'bg-black text-white' : 'bg-white text-zinc-600 hover:bg-zinc-100 hover:text-black'}`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Pairing Card */}
            <div className="border border-black bg-white p-6 box-shadow-hard sm:p-8">
              {activeTab === 'host' ? (
                <div className="flex flex-col items-center text-center">
                  <p className="max-w-md text-sm leading-6 text-zinc-600">
                    {link.connectionDetail}
                  </p>

                  {link.roomCode && link.role === 'host' ? (
                    <>
                      {/* QR Code */}
                      <div className="mt-6 border border-black bg-white p-4 box-shadow-hard-sm">
                        <QRCodeSVG
                          value={link.shareUrl}
                          size={196}
                          bgColor="#ffffff"
                          fgColor="#0a0a0a"
                          level="M"
                        />
                      </div>

                      {/* 6-Character Room Code */}
                      <div className="mt-6 w-full max-w-sm">
                        <p className="text-xs font-medium text-zinc-500">Room Code</p>
                        <div className="mt-1.5 flex items-center justify-between gap-2 border border-black bg-zinc-50 px-5 py-3.5">
                          <span
                            data-testid="room-code-display"
                            className="font-mono-code text-3xl font-bold tracking-[0.16em] text-black"
                          >
                            {formatRoomCode(link.roomCode)}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText(formatRoomCode(link.roomCode), 'code')}
                            className="inline-flex items-center gap-1.5 border border-black bg-white px-3 py-2 text-xs font-semibold text-black transition-colors hover:bg-black hover:text-white"
                          >
                            {copiedKey === 'code' ? (
                              <>
                                <Check size={14} />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={14} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Share Link & New Code */}
                      <div className="mt-4 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row">
                        <button
                          type="button"
                          onClick={() => copyText(link.shareUrl, 'url')}
                          className="inline-flex flex-1 items-center justify-center gap-2 border border-black bg-black px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black"
                        >
                          {copiedKey === 'url' ? (
                            <>
                              <Check size={15} />
                              <span>Link Copied</span>
                            </>
                          ) : (
                            <>
                              <Link2 size={15} />
                              <span>Copy Share Link</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={link.createRoom}
                          className="inline-flex items-center justify-center gap-2 border border-black bg-white px-4 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
                        >
                          <RefreshCw size={15} />
                          <span>New Code</span>
                        </button>
                      </div>

                      <div className="mt-6 flex items-center gap-2 border-t border-zinc-200 pt-4 text-xs text-zinc-500">
                        <ShieldCheck size={15} className="text-black" />
                        <span>Private encrypted transfer • Files are never stored online</span>
                      </div>
                    </>
                  ) : (
                    <div className="mt-6 flex flex-col items-center gap-4 py-6">
                      {isBusy ? (
                        <div className="flex items-center gap-2.5 text-sm font-medium text-zinc-700">
                          <Loader2 size={18} className="animate-spin" />
                          <span>Setting up your room...</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={link.createRoom}
                          className="inline-flex items-center gap-2 border border-black bg-black px-6 py-3.5 text-sm font-semibold text-white box-shadow-hard-sm transition-colors hover:bg-white hover:text-black"
                        >
                          <Wifi size={16} />
                          <span>Create New Room</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleJoinSubmit} className="flex flex-col items-center text-center">
                  <p className="text-sm leading-6 text-zinc-600">
                    Enter the 6-character code shown on your other device.
                  </p>

                  <div className="mt-6 w-full max-w-sm">
                    <label
                      htmlFor="room-code-input"
                      className="block text-left text-xs font-medium text-zinc-500"
                    >
                      Room Code
                    </label>
                    <input
                      id="room-code-input"
                      data-testid="room-code-input"
                      type="text"
                      value={joinInput}
                      onChange={handleJoinInputChange}
                      placeholder="A7K-92P"
                      autoComplete="off"
                      spellCheck={false}
                      className="font-mono-code mt-1.5 w-full border border-black bg-zinc-50 px-5 py-4 text-center text-3xl font-bold uppercase tracking-[0.2em] text-black outline-none focus:bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={normalizeRoomCode(joinInput).length !== 6 || isBusy}
                    className="mt-5 inline-flex w-full max-w-sm items-center justify-center gap-2 border border-black bg-black px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isBusy ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <Wifi size={16} />
                        <span>Connect</span>
                      </>
                    )}
                  </button>

                  <div className="mt-3 w-full max-w-sm">
                    <button
                      type="button"
                      onClick={() => setIsScanningQr((prev) => !prev)}
                      className="inline-flex w-full items-center justify-center gap-2 border border-black bg-white px-6 py-3 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
                    >
                      <Camera size={16} />
                      <span>{isScanningQr ? 'Close Camera' : 'Scan QR Code'}</span>
                    </button>
                  </div>

                  {isScanningQr && (
                    <Suspense
                      fallback={
                        <div className="mt-5 w-full max-w-sm border-2 border-black bg-black p-6 text-center text-xs text-zinc-300">
                          Loading camera scanner...
                        </div>
                      }
                    >
                      <QrScanner
                        onDetected={(code) => {
                          setIsScanningQr(false);
                          setJoinInput(formatRoomCode(code));
                          link.joinRoom(code);
                        }}
                        onClose={() => setIsScanningQr(false)}
                      />
                    </Suspense>
                  )}
                </form>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-6">
            {/* Drag & Drop File Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed border-black p-6 text-center transition-colors sm:p-9 ${
                isDragging ? 'bg-black text-white' : 'bg-white text-black'
              }`}
            >
              <input
                ref={fileInputRef}
                data-testid="file-input"
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  link.addSelectedFiles(e.target.files);
                  e.target.value = '';
                }}
              />

              <div className="mx-auto flex max-w-md flex-col items-center">
                <div
                  className={`grid h-12 w-12 place-items-center border ${
                    isDragging ? 'border-white bg-white text-black' : 'border-black bg-black text-white'
                  }`}
                >
                  <UploadCloud size={22} />
                </div>
                <h2 className="font-display mt-4 text-xl font-bold">
                  Drop files here to send
                </h2>
                <p className={`mt-1 text-sm ${isDragging ? 'text-zinc-300' : 'text-zinc-500'}`}>
                  Photos, videos, PDFs, or any file — sent privately.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 border border-black bg-white px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-zinc-100"
                  >
                    <Files size={15} />
                    <span>Choose Files</span>
                  </button>

                  {link.selectedFiles.length > 0 && (
                    <button
                      type="button"
                      disabled={link.isSending}
                      onClick={() => link.sendFiles()}
                      className="inline-flex items-center gap-2 border border-black bg-black px-5 py-2.5 text-sm font-semibold text-white box-shadow-hard-sm transition-colors hover:bg-white hover:text-black disabled:opacity-45"
                    >
                      <Send size={15} />
                      <span>
                        {link.isSending
                          ? 'Sending...'
                          : `Send ${link.selectedFiles.length} ${
                              link.selectedFiles.length === 1 ? 'File' : 'Files'
                            }`}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Queued Files */}
              {link.selectedFiles.length > 0 && (
                <div className="mt-6 grid gap-2.5 border-t border-black/15 pt-5 text-left sm:grid-cols-2">
                  {link.selectedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${file.size}-${idx}`}
                      className="flex items-center justify-between gap-2 border border-black bg-zinc-50 px-3.5 py-2.5 text-black"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <File size={15} className="shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{file.name}</p>
                          <p className="text-xs text-zinc-500">{formatSize(file.size)}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={link.isSending}
                        onClick={() => link.removeSelectedFile(idx)}
                        className="border border-zinc-300 bg-white p-1 text-zinc-600 hover:border-black hover:text-black disabled:opacity-40"
                        aria-label={`Remove ${file.name}`}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Transfer Progress */}
            {(link.isSending || link.currentReceiveName) && (
              <div className="grid gap-4 border border-black bg-white p-5 box-shadow-hard-sm">
                {link.isSending && (
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">Sending {link.currentSendName}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-medium text-zinc-600">
                          {link.sendProgress}% • {formatSpeed(link.sendSpeedBps)} •{' '}
                          {formatEta(link.sendEtaSeconds)} left
                        </span>
                        <button
                          type="button"
                          onClick={link.cancelSend}
                          className="border border-black bg-white px-2.5 py-1 text-xs font-semibold hover:bg-black hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                    <div className="h-2.5 w-full border border-black bg-zinc-100">
                      <div
                        className="h-full bg-black transition-[width] duration-100"
                        style={{ width: `${link.sendProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {link.currentReceiveName && (
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">Receiving {link.currentReceiveName}</span>
                      <span className="text-xs font-medium text-zinc-600">
                        {link.receiveProgress}% • {formatSpeed(link.receiveSpeedBps)} •{' '}
                        {formatEta(link.receiveEtaSeconds)} left
                      </span>
                    </div>
                    <div className="h-2.5 w-full border border-black bg-zinc-100">
                      <div
                        className="h-full bg-black transition-[width] duration-100"
                        style={{ width: `${link.receiveProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quick Text & Link Share */}
            <div className="border border-black bg-white p-5 sm:p-6">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-black">
                <MessageSquare size={16} />
                <span>Send a Link or Note</span>
              </div>

              <form onSubmit={handleSendText} className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  data-testid="text-share-input"
                  value={textDraft}
                  onChange={(e) => setTextDraft(e.target.value)}
                  placeholder="Paste a link or type a quick message..."
                  className="flex-1 border border-black bg-zinc-50 px-3.5 py-2.5 text-sm text-black outline-none focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={!textDraft.trim()}
                  className="inline-flex items-center justify-center gap-2 border border-black bg-black px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-black disabled:opacity-40"
                >
                  <Send size={14} />
                  <span>Send</span>
                </button>
              </form>

              {link.messages.length > 0 && (
                <div className="mt-4 grid max-h-48 gap-2 overflow-y-auto pr-1">
                  {link.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex items-center justify-between gap-3 border px-3.5 py-2.5 text-sm ${
                        msg.direction === 'received'
                          ? 'border-black bg-zinc-100 text-black'
                          : 'border-zinc-300 bg-white text-zinc-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="mr-2 text-xs font-semibold text-zinc-500">
                          {msg.direction === 'received' ? 'Received:' : 'Sent:'}
                        </span>
                        <span className="break-all">{msg.text}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(msg.text, msg.id)}
                        className="shrink-0 border border-black bg-white px-2.5 py-1 text-xs font-semibold text-black hover:bg-black hover:text-white"
                      >
                        {copiedKey === msg.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Two-Column Received & Sent Files */}
            <div className="grid gap-5 lg:grid-cols-2">
              <section className="border border-black bg-white p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Download size={16} />
                    <span>Received Files ({link.receivedFiles.length})</span>
                  </div>
                  {link.receivedFiles.length > 1 && (
                    <button
                      type="button"
                      onClick={handleDownloadAll}
                      className="border border-black bg-black px-3 py-1 text-xs font-semibold text-white hover:bg-white hover:text-black"
                    >
                      Download All
                    </button>
                  )}
                </div>

                {link.receivedFiles.length > 0 ? (
                  <div className="grid max-h-72 gap-2.5 overflow-y-auto pr-1">
                    {link.receivedFiles.map((file) => (
                      <a
                        key={file.id}
                        href={file.url}
                        download={file.name}
                        className="group flex items-center justify-between gap-3 border border-black bg-zinc-50 px-3.5 py-3 transition-colors hover:bg-black hover:text-white"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <File size={16} className="shrink-0" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{file.name}</p>
                            <p className="text-xs opacity-65">{formatSize(file.size)}</p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 border border-current px-2.5 py-1 text-xs font-semibold">
                          <Download size={13} />
                          <span>Save</span>
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-zinc-400">
                    Files sent from your other device will appear here.
                  </p>
                )}
              </section>

              <section className="border border-black bg-white p-5 sm:p-6">
                <div className="mb-4 flex items-center justify-between border-b border-zinc-200 pb-3">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Send size={16} />
                    <span>Sent Files ({link.sentFiles.length})</span>
                  </div>
                  {(link.sentFiles.length > 0 ||
                    link.receivedFiles.length > 0 ||
                    link.messages.length > 0) && (
                    <button
                      type="button"
                      onClick={link.clearAllFiles}
                      className="inline-flex items-center gap-1 border border-zinc-300 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:border-black hover:text-black"
                    >
                      <Trash2 size={12} />
                      <span>Clear All</span>
                    </button>
                  )}
                </div>

                {link.sentFiles.length > 0 ? (
                  <div className="grid max-h-72 gap-2.5 overflow-y-auto pr-1">
                    {link.sentFiles.map((file) => (
                      <div
                        key={file.id}
                        className="flex items-center justify-between gap-3 border border-zinc-300 bg-zinc-50 px-3.5 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <File size={16} className="shrink-0 text-black" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-black">{file.name}</p>
                            <p className="text-xs text-zinc-500">{formatSize(file.size)}</p>
                          </div>
                        </div>
                        <span
                          className={`border px-2.5 py-0.5 text-xs font-semibold ${
                            file.status === 'sent'
                              ? 'border-black bg-black text-white'
                              : 'border-zinc-400 bg-white text-zinc-600'
                          }`}
                        >
                          {file.status === 'sent' ? 'Sent' : 'Cancelled'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-zinc-400">
                    Files you send will be listed here.
                  </p>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
