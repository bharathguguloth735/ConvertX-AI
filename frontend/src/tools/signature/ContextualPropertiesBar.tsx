import React from 'react';
import { Edit3, Trash2, Check } from 'lucide-react';
import { PlacedElement } from './types';

export interface ContextualPropertiesBarProps {
  selectedElement: PlacedElement;
  setElements: React.Dispatch<React.SetStateAction<PlacedElement[]>>;
  setSelectedElementId: (id: string | null) => void;
  pushHistory: (newElements: PlacedElement[]) => void;
  elements: PlacedElement[];
}

export const ContextualPropertiesBar: React.FC<ContextualPropertiesBarProps> = ({
  selectedElement,
  setElements,
  setSelectedElementId,
  pushHistory,
  elements,
}) => {
  return (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-4 py-2 shadow-xs z-20 transition-all">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200/80 flex items-center gap-1.5 text-[11px]">
            <Edit3 className="w-3.5 h-3.5 text-blue-600" />
            {selectedElement.is_edit
              ? 'Edit PDF Text'
              : selectedElement.type === 'text'
              ? 'Text Box'
              : selectedElement.type}
            :
          </span>

          {/* Text / Text Edit typography options */}
          {(selectedElement.type === 'text' || selectedElement.type === 'text_edit') && (
            <>
              {/* Font Family */}
              <select
                value={selectedElement.font_family || 'sans'}
                onChange={(e) => {
                  const fam = e.target.value as 'sans' | 'serif' | 'monospace';
                  setElements((prev) =>
                    prev.map((item) =>
                      item.id === selectedElement.id ? { ...item, font_family: fam } : item
                    )
                  );
                }}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="sans">Arial / Sans</option>
                <option value="serif">Times / Serif</option>
                <option value="monospace">Courier / Mono</option>
              </select>

              {/* Font Size controls */}
              <div className="flex items-center bg-slate-50 border border-slate-300 rounded-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) =>
                      prev.map((item) =>
                        item.id === selectedElement.id
                          ? { ...item, font_size: Math.max(6, (item.font_size || 12) - 1) }
                          : item
                      )
                    );
                  }}
                  className="px-2 py-1 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  title="Decrease font size"
                >
                  -
                </button>
                <span className="px-2 text-xs font-mono font-bold text-slate-800">
                  {selectedElement.font_size || 12} pt
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) =>
                      prev.map((item) =>
                        item.id === selectedElement.id
                          ? { ...item, font_size: Math.min(72, (item.font_size || 12) + 1) }
                          : item
                      )
                    );
                  }}
                  className="px-2 py-1 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                  title="Increase font size"
                >
                  +
                </button>
              </div>

              {/* Bold toggle */}
              <button
                type="button"
                onClick={() => {
                  setElements((prev) =>
                    prev.map((item) =>
                      item.id === selectedElement.id ? { ...item, is_bold: !item.is_bold } : item
                    )
                  );
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-black transition cursor-pointer ${
                  selectedElement.is_bold
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                }`}
                title="Bold"
              >
                B
              </button>

              {/* Italic toggle */}
              <button
                type="button"
                onClick={() => {
                  setElements((prev) =>
                    prev.map((item) =>
                      item.id === selectedElement.id ? { ...item, is_italic: !item.is_italic } : item
                    )
                  );
                }}
                className={`px-2.5 py-1 rounded-lg text-xs font-serif italic font-bold transition cursor-pointer ${
                  selectedElement.is_italic
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                }`}
                title="Italic"
              >
                I
              </button>

              {/* Color Palette */}
              <div className="flex items-center gap-1.5 bg-slate-50 px-2 py-1 rounded-lg border border-slate-300">
                <span className="text-[11px] text-slate-500 font-semibold">Color:</span>
                {['#000000', '#1e3a8a', '#dc2626', '#16a34a', '#d97706'].map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() =>
                      setElements((prev) =>
                        prev.map((item) =>
                          item.id === selectedElement.id ? { ...item, color: col } : item
                        )
                      )
                    }
                    style={{ backgroundColor: col }}
                    className={`w-4 h-4 rounded-full border border-slate-300 transition cursor-pointer ${
                      selectedElement.color === col
                        ? 'ring-2 ring-blue-600 scale-110'
                        : 'hover:scale-105'
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={selectedElement.color || '#000000'}
                  onChange={(e) =>
                    setElements((prev) =>
                      prev.map((item) =>
                        item.id === selectedElement.id ? { ...item, color: e.target.value } : item
                      )
                    )
                  }
                  className="w-5 h-5 rounded cursor-pointer border-0 p-0 bg-transparent"
                  title="Custom color"
                />
              </div>

              {/* Whiteout / Opaque Mask Toggle */}
              <button
                type="button"
                onClick={() => {
                  setElements((prev) =>
                    prev.map((item) =>
                      item.id === selectedElement.id ? { ...item, opaque: !item.opaque } : item
                    )
                  );
                }}
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition flex items-center gap-1.5 cursor-pointer ${
                  selectedElement.opaque || selectedElement.is_edit
                    ? 'bg-slate-100 text-slate-800 border-slate-300 shadow-2xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
                title="Toggle solid whiteout mask behind text"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    selectedElement.opaque || selectedElement.is_edit
                      ? 'bg-emerald-500'
                      : 'bg-slate-300'
                  }`}
                />
                <span>Whiteout Mask</span>
              </button>

              {/* Revert original text */}
              {selectedElement.is_edit && selectedElement.original_text && (
                <button
                  type="button"
                  onClick={() => {
                    setElements((prev) =>
                      prev.map((item) =>
                        item.id === selectedElement.id
                          ? { ...item, text: item.original_text }
                          : item
                      )
                    );
                  }}
                  className="text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg transition cursor-pointer"
                  title="Reset back to original PDF text"
                >
                  ↺ Revert Text
                </button>
              )}
            </>
          )}

          {/* Signature controls */}
          {selectedElement.type === 'signature' && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 font-semibold">Size:</span>
              {[
                { label: 'Small', w: 120, h: 45 },
                { label: 'Medium', w: 160, h: 60 },
                { label: 'Large', w: 220, h: 80 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    setElements((prev) =>
                      prev.map((item) =>
                        item.id === selectedElement.id
                          ? { ...item, width: preset.w, height: preset.h }
                          : item
                      )
                    )
                  }
                  className="bg-white border border-slate-300 hover:bg-blue-50 px-2.5 py-1 rounded-lg text-slate-700 font-semibold text-xs cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Delete / Commit buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              pushHistory(elements.filter((e) => e.id !== selectedElement.id));
              setSelectedElementId(null);
            }}
            className="text-rose-600 hover:text-rose-700 font-bold flex items-center gap-1 bg-white hover:bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{selectedElement.is_edit ? 'Undo Edit' : 'Delete'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedElementId(null)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-1 rounded-lg shadow-xs transition flex items-center gap-1 cursor-pointer"
            title="Finish editing (Enter / Esc)"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default ContextualPropertiesBar;
