import React, { useRef, useState } from 'react';
import { ExternalLink, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import { Section } from './DetailLayout';

export interface AttachmentItem {
  id: number;
  filename: string;
  href: string;
  meta?: string; // e.g. "Max Hoyle · 3 Dec 2026"
}

// Attachments block shared by tickets and tasks: file list plus click/drag-and-drop upload.
export default function Attachments({
  items,
  onUpload,
  onDelete,
  uploading,
  accept,
}: {
  items: AttachmentItem[];
  onUpload: (files: File[]) => void;
  onDelete: (id: number) => void;
  uploading: boolean;
  accept?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function take(list: FileList | null) {
    const files = list ? Array.from(list) : [];
    if (files.length) onUpload(files);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <Section
      title={`Attachments (${items.length})`}
      icon={<Paperclip className="h-4 w-4" />}
      action={
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          {uploading ? 'Uploading…' : 'Add file'}
        </button>
      }
    >
      <input ref={inputRef} type="file" multiple accept={accept} className="hidden" onChange={(e) => take(e.target.files)} />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          take(e.dataTransfer.files);
        }}
        className={`rounded-lg border border-dashed transition-colors ${dragging ? 'border-brand-600 bg-blue-50/50' : 'border-gray-200'}`}
      >
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">Drop files here or use “Add file”</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {items.map((a) => (
              <li key={a.id} className="group flex items-center gap-3 px-3 py-2.5">
                <FileText className="h-4 w-4 shrink-0 text-gray-400" />
                <a
                  href={a.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-w-0 flex-1 items-center gap-1 truncate text-sm text-brand-700 hover:underline"
                >
                  <span className="truncate">{a.filename}</span>
                  <ExternalLink className="h-3 w-3 shrink-0 text-gray-400" />
                </a>
                {a.meta && <span className="num hidden text-xs text-gray-400 sm:inline">{a.meta}</span>}
                <button
                  type="button"
                  onClick={() => onDelete(a.id)}
                  aria-label={`Remove ${a.filename}`}
                  className="text-gray-300 opacity-0 transition hover:text-red-500 focus:opacity-100 group-hover:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Section>
  );
}
