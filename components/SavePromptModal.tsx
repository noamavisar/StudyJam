import React, { useState } from 'react';
import Modal from './Modal';

interface SavePromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  promptBody: string;
  onSave: (title: string, tags: string[]) => void;
}

const SavePromptModal: React.FC<SavePromptModalProps> = ({ isOpen, onClose, promptBody, onSave }) => {
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState('');

  const handleSave = () => {
    if (!title.trim()) {
      // Simple validation, could be improved with an error message
      return;
    }
    const tagArray = tags.split(',').map(t => t.trim()).filter(Boolean);
    onSave(title.trim(), tagArray);
    onClose(); // Close after saving
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Save Prompt Template">
      <div className="space-y-4">
        <div>
          <label htmlFor="prompt-title" className="block text-sm font-medium text-slate-600 dark:text-slate-300">Title</label>
          <input
            type="text"
            id="prompt-title"
            value={title}
            onChange={e => setTitle(e.target.value)}
            className="mt-1 block w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md shadow-sm py-2 px-3 text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-jam-blue dark:focus:ring-pink-500 sm:text-sm"
            placeholder="e.g., Key Concepts Prompt"
            required
            autoFocus
          />
        </div>
        <div>
          <label htmlFor="prompt-tags" className="block text-sm font-medium text-slate-600 dark:text-slate-300">Tags</label>
          <input
            type="text"
            id="prompt-tags"
            value={tags}
            onChange={e => setTags(e.target.value)}
            className="mt-1 block w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md shadow-sm py-2 px-3 text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-jam-blue dark:focus:ring-pink-500 sm:text-sm"
            placeholder="e.g., biology, chapter-3, definitions"
          />
           <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Separate tags with commas.</p>
        </div>
        <div>
            <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">Prompt Body</label>
            <p className="mt-1 text-sm p-3 bg-slate-100 dark:bg-slate-900/50 rounded-md text-slate-700 dark:text-slate-300 border border-jam-border dark:border-slate-700">
                {promptBody}
            </p>
        </div>
        <div className="flex justify-end space-x-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600">
                Cancel
            </button>
            <button onClick={handleSave} disabled={!title.trim()} className="px-4 py-2 text-sm font-medium text-white bg-jam-dark rounded-lg hover:bg-black dark:bg-pink-600 dark:hover:bg-pink-700 disabled:bg-slate-400 dark:disabled:bg-slate-600">
                Save
            </button>
        </div>
      </div>
    </Modal>
  );
};

export default SavePromptModal;