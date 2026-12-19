import React, { useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Plus,
  GitBranch,
  CornerDownRight,
  MessageSquarePlus,
  SquareDashed,
  Braces,
  ArrowUpRight,
  Sigma,
  Mic,
  Paperclip,
  Image as ImageIcon,
  CheckSquare,
  Download,
  Upload,
  FilePlus2,
  FolderGit2,
  History,
  Lock,
  Search,
  Paintbrush,
  Camera,
  Sun,
  Moon,
  PanelRight,
  Network,
  ListTree,
  GanttChart,
  Presentation,
  Focus,
  ChevronDown,
  Sparkles,
  Keyboard,
  Compass,
  RotateCcw,
  Cloud,
  User,
} from 'lucide-react';
import type { ViewMode } from '../types/mindmap';
import type { AuthUser } from '../api/cloudClient';

interface ToolbarProps {
  workbookTitle: string;
  onRenameWorkbook: (title: string) => void;
  viewMode: ViewMode;
  onSetViewMode: (mode: ViewMode) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  hasSelectedTopic: boolean;
  uiTheme: 'light' | 'dark';
  onToggleUiTheme: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  relMode: boolean;
  onToggleRelMode: () => void;
  shotMode: boolean;
  onToggleShotMode: () => void;
  hasCopiedStyle: boolean;
  onFormatPainter: () => void;
  hasPasswordHint: boolean;
  // Cloud account
  cloudUser: AuthUser | null;
  onOpenAccount: () => void;
  // Insert actions
  onAddChild: () => void;
  onAddSibling: () => void;
  onAddFloating: () => void;
  onAddBoundary: () => void;
  onAddSummary: () => void;
  onToggleCallout: () => void;
  onToggleTask: () => void;
  onOpenEquation: () => void;
  onOpenAudio: () => void;
  onTriggerAttachment: () => void;
  onTriggerImage: () => void;
  // File menu actions
  onOpenTemplates: () => void;
  onOpenTextToMap: () => void;
  onTriggerImport: () => void;
  onTriggerMerge: () => void;
  onOpenExport: () => void;
  onOpenHistory: () => void;
  onOpenPassword: () => void;
  onOpenFind: () => void;
  onOpenShortcuts: () => void;
  onStartTour: () => void;
  onResetWorkbook: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = (props) => {
  const [fileOpen, setFileOpen] = useState(false);
  const [insertOpen, setInsertOpen] = useState(false);
  const fileMenuRef = useRef<HTMLDivElement>(null);
  const insertMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (fileMenuRef.current && !fileMenuRef.current.contains(e.target as Node)) {
        setFileOpen(false);
      }
      if (insertMenuRef.current && !insertMenuRef.current.contains(e.target as Node)) {
        setInsertOpen(false);
      }
    };
    if (fileOpen || insertOpen) window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [fileOpen, insertOpen]);

  const views: Array<{ id: ViewMode; label: string; icon: React.ReactNode }> = [
    { id: 'map', label: 'Map', icon: <Network size={14} /> },
    { id: 'outliner', label: 'Outliner', icon: <ListTree size={14} /> },
    { id: 'gantt', label: 'Gantt', icon: <GanttChart size={14} /> },
    { id: 'pitch', label: 'Pitch', icon: <Presentation size={14} /> },
    { id: 'zen', label: 'ZEN', icon: <Focus size={14} /> },
  ];

  return (
    <header className="studio-toolbar" role="banner">
      {/* Left: Brand, File Menu, Title, Undo/Redo, Consolidated Insert Tools */}
      <div className="tb-group">
        <div className="tb-brand" title="Xmind Studio — All Pro & Premium Features Unlocked">
          <div className="tb-logo-mark">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 6c4 0 5 6 7 6s3-6 7-6" />
              <path d="M5 18c4 0 5-6 7-6s3 6 7 6" />
            </svg>
          </div>
          <span>Xmind</span>
          <span className="badge-pro">PRO</span>
        </div>

        <div className="menu-wrap" ref={fileMenuRef}>
          <button
            id="btn-file-menu"
            className="tb-btn"
            onClick={() => { setInsertOpen(false); setFileOpen((v) => !v); }}
            aria-expanded={fileOpen}
          >
            File <ChevronDown size={13} />
          </button>
          {fileOpen && (
            <div className="dropdown-menu">
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onOpenAccount(); }}>
                <Cloud size={15} /> {props.cloudUser ? 'Cloud Workbooks & Account…' : 'Sign In / Cloud Sync…'}
              </button>
              <div className="menu-sep" />
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onOpenTemplates(); }}>
                <FilePlus2 size={15} /> New from Template...
              </button>
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onOpenTextToMap(); }}>
                <Sparkles size={15} /> Smart Text / Markdown to Map
              </button>
              <div className="menu-sep" />
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onTriggerImport(); }}>
                <Upload size={15} /> Import (.xmind, .md, .opml, .xmindlock)
              </button>
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onTriggerMerge(); }}>
                <FolderGit2 size={15} /> Merge .xmind File
              </button>
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onOpenExport(); }}>
                <Download size={15} /> Export Hub (SVG, PNG, PDF, Office...)
              </button>
              <div className="menu-sep" />
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onOpenHistory(); }}>
                <History size={15} /> Version History
              </button>
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onOpenPassword(); }}>
                <Lock size={15} /> Password Protection / Lock
              </button>
              <div className="menu-sep" />
              <button className="menu-item" onClick={() => { setFileOpen(false); props.onStartTour(); }}>
                <Compass size={15} /> Restart Guided Tour
              </button>
              <button className="menu-item" style={{ color: '#DC2626' }} onClick={() => { setFileOpen(false); props.onResetWorkbook(); }}>
                <RotateCcw size={15} /> Reset to Starter Workbook
              </button>
            </div>
          )}
        </div>

        <input
          aria-label="Workbook title"
          className="tb-doc-title"
          value={props.workbookTitle}
          onChange={(e) => props.onRenameWorkbook(e.target.value)}
        />
        {props.hasPasswordHint && (
          <button
            className="tb-btn icon-only"
            title="Password hint configured"
            onClick={props.onOpenPassword}
          >
            <Lock size={14} color="#139A72" />
          </button>
        )}

        <div className="tb-divider" />

        <button className="tb-btn icon-only" title="Undo (Ctrl+Z)" disabled={!props.canUndo} onClick={props.onUndo}>
          <Undo2 size={15} />
        </button>
        <button className="tb-btn icon-only" title="Redo (Ctrl+Y)" disabled={!props.canRedo} onClick={props.onRedo}>
          <Redo2 size={15} />
        </button>

        <div className="tb-divider" />

        {/* High-frequency spatial tools + consolidated Insert popover */}
        <div id="tb-insert-group" className="tb-group">
          <button className="tb-btn" title="Add Subtopic (Tab)" disabled={!props.hasSelectedTopic} onClick={props.onAddChild}>
            <CornerDownRight size={14} /> <span className="tb-label">Topic</span>
          </button>
          <button className="tb-btn icon-only" title="Add Sibling (Enter)" disabled={!props.hasSelectedTopic} onClick={props.onAddSibling}>
            <Plus size={15} />
          </button>
          <button
            className={`tb-btn icon-only ${props.relMode ? 'active' : ''}`}
            title="Insert Relationship Arrow"
            onClick={props.onToggleRelMode}
          >
            <ArrowUpRight size={15} />
          </button>
          <button className="tb-btn icon-only" title="Add Boundary" disabled={!props.hasSelectedTopic} onClick={props.onAddBoundary}>
            <SquareDashed size={15} />
          </button>
          <button className="tb-btn icon-only" title="Add Summary" disabled={!props.hasSelectedTopic} onClick={props.onAddSummary}>
            <Braces size={15} />
          </button>

          <div className="menu-wrap" ref={insertMenuRef}>
            <button
              id="btn-insert-menu"
              className={`tb-btn ${insertOpen ? 'active' : ''}`}
              title="Insert more elements (Callout, Task, Equation, Audio, Attachment, Image)"
              onClick={() => { setFileOpen(false); setInsertOpen((v) => !v); }}
              aria-expanded={insertOpen}
            >
              <span>Insert</span> <ChevronDown size={13} />
            </button>
            {insertOpen && (
              <div className="dropdown-menu">
                <button className="menu-item" onClick={() => { setInsertOpen(false); props.onAddFloating(); }}>
                  <GitBranch size={15} /> Floating Topic
                </button>
                <button className="menu-item" disabled={!props.hasSelectedTopic} onClick={() => { setInsertOpen(false); props.onToggleCallout(); }}>
                  <MessageSquarePlus size={15} /> Callout Bubble
                </button>
                <button className="menu-item" disabled={!props.hasSelectedTopic} onClick={() => { setInsertOpen(false); props.onToggleTask(); }}>
                  <CheckSquare size={15} /> Task Checkbox & Dates
                </button>
                <div className="menu-sep" />
                <button className="menu-item" disabled={!props.hasSelectedTopic} onClick={() => { setInsertOpen(false); props.onOpenEquation(); }}>
                  <Sigma size={15} /> LaTeX Equation
                </button>
                <button className="menu-item" disabled={!props.hasSelectedTopic} onClick={() => { setInsertOpen(false); props.onOpenAudio(); }}>
                  <Mic size={15} /> Audio Note
                </button>
                <button className="menu-item" disabled={!props.hasSelectedTopic} onClick={() => { setInsertOpen(false); props.onTriggerAttachment(); }}>
                  <Paperclip size={15} /> File Attachment
                </button>
                <button className="menu-item" disabled={!props.hasSelectedTopic} onClick={() => { setInsertOpen(false); props.onTriggerImage(); }}>
                  <ImageIcon size={15} /> Image
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Center: View Switcher */}
      <nav id="view-switcher" className="view-switcher" aria-label="View mode">
        {views.map((v) => (
          <button
            key={v.id}
            id={`view-tab-${v.id}`}
            className={`view-tab ${props.viewMode === v.id ? 'active' : ''}`}
            onClick={() => props.onSetViewMode(v.id)}
          >
            {v.icon}
            <span>{v.label}</span>
          </button>
        ))}
      </nav>

      {/* Right: Tools & Export */}
      <div className="tb-group">
        <button
          className={`tb-btn icon-only ${props.shotMode ? 'active' : ''}`}
          title="Map Shot (Drag region to capture PNG/SVG)"
          onClick={props.onToggleShotMode}
        >
          <Camera size={15} />
        </button>
        <button
          className={`tb-btn icon-only ${props.hasCopiedStyle ? 'active' : ''}`}
          title={props.hasCopiedStyle ? 'Paste Copied Style to Selected Topic' : 'Format Painter (Copy Topic Style)'}
          disabled={!props.hasSelectedTopic}
          onClick={props.onFormatPainter}
        >
          <Paintbrush size={14} />
        </button>
        <button className="tb-btn icon-only" title="Find & Replace (Ctrl+F)" onClick={props.onOpenFind}>
          <Search size={14} />
        </button>
        <button className="tb-btn icon-only" title="Version History" onClick={props.onOpenHistory}>
          <History size={14} />
        </button>
        <button id="btn-shortcuts" className="tb-btn icon-only" title="Keyboard Shortcuts (?)" onClick={props.onOpenShortcuts}>
          <Keyboard size={14} />
        </button>
        <button id="btn-tour" className="tb-btn icon-only" title="Start Interactive Tour" onClick={props.onStartTour}>
          <Compass size={14} />
        </button>
        <button className="tb-btn icon-only" title="Toggle Dark/Light UI" onClick={props.onToggleUiTheme}>
          {props.uiTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        </button>
        <button id="btn-export-hub" className="tb-btn primary" onClick={props.onOpenExport}>
          <Download size={14} /> Export
        </button>
        <button
          id="btn-account"
          className={`account-btn ${props.cloudUser ? 'signed-in' : ''}`}
          title={
            props.cloudUser
              ? `${props.cloudUser.name} (${props.cloudUser.email}) — Cloud Workbooks`
              : 'Sign in or create account for Cloudflare sync'
          }
          onClick={props.onOpenAccount}
        >
          {props.cloudUser ? (
            (props.cloudUser.name || props.cloudUser.email).trim().slice(0, 2).toUpperCase()
          ) : (
            <User size={14} />
          )}
        </button>
        <button
          className={`tb-btn icon-only ${props.inspectorOpen ? 'active' : ''}`}
          title="Toggle Format Inspector"
          onClick={props.onToggleInspector}
        >
          <PanelRight size={15} />
        </button>
      </div>
    </header>
  );
};
