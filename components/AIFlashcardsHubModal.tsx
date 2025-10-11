import React, { useState, useMemo, useRef } from 'react';
import Modal from './Modal';
import { FlashcardDeck, ProjectFile } from '../types';
import { getFileIcon } from '../utils/fileUtils';
import { getFile } from '../utils/idb';
import { generatePromptSuggestions } from '../services/geminiService';

interface AIFlashcardsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  decks: FlashcardDeck[];
  projectFiles: ProjectFile[];
  isLoading: boolean;
  onGenerate: (topic: string, files: File[], linkFiles: ProjectFile[]) => void;
  onStudyDeck: (deck: FlashcardDeck) => void;
  onEditDeck: (deck: FlashcardDeck) => void;
  onDeleteDeck: (deckId: string) => void;
}

type HubTab = 'myDecks' | 'generate';
type FileSelectionTab = 'upload' | 'select';

const AIFlashcardsHubModal: React.FC<AIFlashcardsHubModalProps> = (props) => {
  const [activeHubTab, setActiveHubTab] = useState<HubTab>('myDecks');

  // "My Decks" state
  const [searchTerm, setSearchTerm] = useState('');
  const filteredDecks = useMemo(() => {
    return [...props.decks]
      .sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .filter(deck => deck.name.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [props.decks, searchTerm]);

  // "Generate New" state
  const [topic, setTopic] = useState('');
  const [activeFileTab, setActiveFileTab] = useState<FileSelectionTab>('select');
  const [tempFiles, setTempFiles] = useState<File[]>([]);
  const [selectedProjectFileIds, setSelectedProjectFileIds] = useState<string[]>([]);
  const [promptSuggestions, setPromptSuggestions] = useState<string[]>([]);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [copiedSuggestion, setCopiedSuggestion] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setTempFiles(prev => [...prev, ...Array.from(event.target.files!)]);
    }
    if (event.target) event.target.value = '';
  };

  const handleProjectFileToggle = (fileId: string) => {
    setSelectedProjectFileIds(prev => 
        prev.includes(fileId) ? prev.filter(id => id !== fileId) : [...prev, fileId]
    );
  };

  const handleSubmitGeneration = async () => {
    if (!topic.trim()) return;
    const selectedProjectFiles = props.projectFiles.filter(pf => selectedProjectFileIds.includes(pf.id));
    const localProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'local');
    const linkProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'link');
    const filesFromProject = await Promise.all(
      localProjectFiles.map(async (pf) => {
        const blob = await getFile(pf.id);
        return blob ? new File([blob], pf.name, { type: pf.type }) : null;
      })
    );
    const allFiles = [...tempFiles, ...filesFromProject.filter((f): f is File => f !== null)];
    props.onGenerate(topic, allFiles, linkProjectFiles);
  };
  
  const totalSelectedFiles = tempFiles.length + selectedProjectFileIds.length;

  const handleSuggestPrompts = async () => {
    setIsSuggesting(true);
    setSuggestionError(null);
    setPromptSuggestions([]);
    try {
        const selectedProjectFiles = props.projectFiles.filter(pf => selectedProjectFileIds.includes(pf.id));
        const localProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'local');
        const linkProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'link');
        const filesFromProject = await Promise.all(
          localProjectFiles.map(async (pf) => {
            const blob = await getFile(pf.id);
            return blob ? new File([blob], pf.name, { type: pf.type }) : null;
          })
        );
        const allFiles = [...tempFiles, ...filesFromProject.filter((f): f is File => f !== null)];
        const suggestions = await generatePromptSuggestions(allFiles, linkProjectFiles);
        setPromptSuggestions(suggestions);
    } catch(e: any) {
        setSuggestionError(e.message || "An error occurred while suggesting prompts.");
    } finally {
        setIsSuggesting(false);
    }
  };

  const handleCopySuggestion = (suggestion: string) => {
    navigator.clipboard.writeText(suggestion);
    setTopic(suggestion);
    setCopiedSuggestion(suggestion);
    setTimeout(() => setCopiedSuggestion(null), 2000);
  };

  return (
    <Modal isOpen={props.isOpen} onClose={props.onClose} title="AI Flashcards Hub" maxWidth="max-w-2xl">
      <div className="flex border-b border-jam-border dark:border-slate-700 mb-4">
        <button onClick={() => setActiveHubTab('myDecks')} className={`px-4 py-2 text-sm font-semibold border-b-2 ${activeHubTab === 'myDecks' ? 'border-pink-500 text-pink-600 dark:text-pink-400' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-jam-dark dark:hover:text-slate-200'}`}>My Decks</button>
        <button onClick={() => setActiveHubTab('generate')} className={`px-4 py-2 text-sm font-semibold border-b-2 ${activeHubTab === 'generate' ? 'border-pink-500 text-pink-600 dark:text-pink-400' : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-jam-dark dark:hover:text-slate-200'}`}>Generate New</button>
      </div>

      {activeHubTab === 'myDecks' && (
        <div className="space-y-4">
          <input
            type="text"
            placeholder="Search decks..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md shadow-sm py-2 px-3 text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-jam-blue dark:focus:ring-pink-500 sm:text-sm"
          />
          <div className="space-y-2 max-h-96 overflow-y-auto pr-2">
            {filteredDecks.length > 0 ? filteredDecks.map(deck => (
              <div key={deck.id} className="flex items-center justify-between p-3 bg-slate-100 dark:bg-slate-900/50 rounded-md">
                <div className="flex-1 min-w-0 mr-2">
                  <p className="text-md font-semibold text-jam-dark dark:text-slate-200 truncate">{deck.name}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{deck.flashcards.length} cards</p>
                </div>
                <div className="flex items-center space-x-2 flex-shrink-0">
                  <button onClick={() => props.onStudyDeck(deck)} className="px-3 py-1.5 text-sm font-semibold text-white bg-jam-blue rounded-lg hover:bg-blue-600 dark:bg-pink-600 dark:hover:bg-pink-700">Study</button>
                  <button onClick={() => props.onEditDeck(deck)} className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path d="m5.433 13.917 1.262-3.155A4 4 0 0 1 7.58 9.42l6.92-6.918a2.121 2.121 0 0 1 3 3l-6.92 6.918c-.383.383-.84.685-1.343.886l-3.154 1.262a.5.5 0 0 1-.65-.65Z" /><path d="M3.5 5.75c0-.69.56-1.25 1.25-1.25H10A.75.75 0 0 0 10 3H4.75A2.75 2.75 0 0 0 2 5.75v9.5A2.75 2.75 0 0 0 4.75 18h9.5A2.75 2.75 0 0 0 17 15.25V10a.75.75 0 0 0-1.5 0v5.25c0 .69-.56 1.25-1.25-1.25h-9.5c-.69 0-1.25-.56-1.25-1.25v-9.5Z" /></svg></button>
                  <button onClick={() => props.onDeleteDeck(deck.id)} className="p-2 text-slate-500 hover:text-red-500 dark:text-slate-400 dark:hover:text-red-400"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.58.22-2.365.468a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193v-.443A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z" clipRule="evenodd" /></svg></button>
                </div>
              </div>
            )) : <p className="text-center text-sm text-slate-500 dark:text-slate-400 py-8">No decks found. Try the "Generate New" tab!</p>}
          </div>
        </div>
      )}

      {activeHubTab === 'generate' && (
        <div className="space-y-4">
            <div>
                <label htmlFor="flashcard-topic" className="block text-sm font-medium text-slate-600 dark:text-slate-300">Flashcard Topic</label>
                <div className="flex items-center space-x-2 mt-1">
                    <input type="text" id="flashcard-topic" value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g., Key Concepts in Photosynthesis" className="block w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md shadow-sm py-2 px-3 text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-jam-blue dark:focus:ring-pink-500 sm:text-sm" />
                    <button type="button" onClick={handleSuggestPrompts} disabled={isSuggesting || totalSelectedFiles === 0} className="flex-shrink-0 p-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-50" title={totalSelectedFiles === 0 ? "Select a file to get suggestions" : "Suggest prompts"}>
                        {isSuggesting ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-slate-500"></div> : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M10 2a.75.75 0 0 1 .75.75v1.25a.75.75 0 0 1-1.5 0V2.75A.75.75 0 0 1 10 2ZM5.207 5.207a.75.75 0 0 1 1.06 0l.707.707a.75.75 0 0 1-1.06 1.06l-.707-.707a.75.75 0 0 1 0-1.06ZM2 10a.75.75 0 0 1 .75-.75h1.25a.75.75 0 0 1 0 1.5H2.75A.75.75 0 0 1 2 10ZM5.914 14.086a.75.75 0 0 1 0-1.06l.707-.707a.75.75 0 1 1 1.06 1.06l-.707.707a.75.75 0 0 1-1.06 0ZM14.086 5.914a.75.75 0 0 1 1.06 0l.707.707a.75.75 0 0 1-1.06 1.06l-.707-.707a.75.75 0 0 1 0-1.06ZM18 10a.75.75 0 0 1 .75-.75h1.25a.75.75 0 0 1 0 1.5H18.75A.75.75 0 0 1 18 10ZM13.379 13.379a.75.75 0 0 1 1.06 0l.707.707a.75.75 0 0 1-1.06 1.06l-.707-.707a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" /><path d="m10 6.25c-1.933 0-3.5 1.567-3.5 3.5s1.567 3.5 3.5 3.5 3.5-1.567 3.5-3.5-1.567-3.5-3.5-3.5Z" /></svg>}
                    </button>
                </div>
            </div>
            {isSuggesting && <p className="text-sm text-center text-slate-500">Thinking...</p>}
            {suggestionError && <p className="text-sm text-red-500 bg-red-500/10 p-2 rounded-md">{suggestionError}</p>}
            {promptSuggestions.length > 0 && <div className="space-y-2 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-jam-border dark:border-slate-700">{promptSuggestions.map((s, i) => <div key={i} className="group flex items-center justify-between text-sm p-2 rounded-md bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/50"><span className="text-jam-dark dark:text-slate-300 mr-2">{s}</span><button onClick={() => handleCopySuggestion(s)} title="Copy and use">{copiedSuggestion === s ? <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5 text-green-500"><path fillRule="evenodd" d="M16.704 4.153a.75.75 0 0 1 .143 1.052l-8 10.5a.75.75 0 0 1-1.127.075l-4.5-4.5a.75.75 0 0 1 1.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 0 1 1.052-.143Z" clipRule="evenodd" /></svg> : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5 text-slate-400"><path d="M7 3.5A1.5 1.5 0 0 1 8.5 2h3.879a1.5 1.5 0 0 1 1.06.44l3.122 3.12A1.5 1.5 0 0 1 17 6.622V16.5a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 6 16.5v-13Zm0-1.5A3 3 0 0 0 4.5 5v11.5A3 3 0 0 0 7.5 18h8a3 3 0 0 0 3-3V6.622a3 3 0 0 0-.879-2.121L14.499 1.38a3 3 0 0 0-2.121-.879H8.5Z" /><path d="M7 8.25a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-4.5A.75.75 0 0 1 7 8.25Zm0 3a.75.75 0 0 1 .75-.75h4.5a.75.75 0 0 1 0 1.5h-4.5A.75.75 0 0 1 7 11.25Z" /></svg>}</button></div>)}</div>}
            <div>
                <p className="block text-sm font-medium text-slate-600 dark:text-slate-300">Study Materials (Optional)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">For more specific flashcards, upload or select relevant notes, PDFs, or links.</p>
            </div>
            <div className="border border-jam-border dark:border-slate-700 rounded-lg"><div className="flex border-b border-jam-border dark:border-slate-700"><button onClick={() => setActiveFileTab('select')} className={`flex-1 p-2 text-sm font-medium ${activeFileTab === 'select' ? 'bg-white dark:bg-slate-700/50 text-jam-dark dark:text-slate-200' : 'bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400'}`}>From Project Files</button><button onClick={() => setActiveFileTab('upload')} className={`flex-1 p-2 text-sm font-medium ${activeFileTab === 'upload' ? 'bg-white dark:bg-slate-700/50 text-jam-dark dark:text-slate-200' : 'bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400'}`}>Upload New</button></div><div className="p-3 bg-white/50 dark:bg-slate-900/30 max-h-48 overflow-y-auto">{activeFileTab === 'select' ? <div className="space-y-2">{props.projectFiles.length > 0 ? props.projectFiles.map(file => <label key={file.id} className="flex items-center p-2 bg-slate-100 dark:bg-slate-900/50 rounded-md cursor-pointer"><input type="checkbox" checked={selectedProjectFileIds.includes(file.id)} onChange={() => handleProjectFileToggle(file.id)} className="w-4 h-4 text-jam-blue rounded focus:ring-jam-blue dark:focus:ring-pink-600" /><span className="ml-3 text-xl">{getFileIcon(file.type, file.url)}</span><span className="ml-2 text-sm font-medium text-jam-dark dark:text-slate-200 truncate">{file.name}</span></label>) : <p className="text-sm text-center text-slate-500 py-4">No files in this project.</p>}</div> : <div><input type="file" multiple ref={fileInputRef} onChange={handleFileChange} className="hidden" /><button onClick={() => fileInputRef.current?.click()} className="w-full text-center p-4 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-lg"><p className="text-sm text-slate-500">Click or drag to upload temporary files</p></button><div className="mt-2 space-y-1">{tempFiles.map((f, i) => <div key={i} className="text-xs p-1 bg-slate-100 dark:bg-slate-700 rounded text-slate-600">{f.name}</div>)}</div></div>}</div></div>
            <div className="flex justify-end pt-2"><button onClick={handleSubmitGeneration} disabled={props.isLoading || !topic.trim()} className="w-full flex justify-center items-center px-4 py-2 text-sm font-medium text-white bg-jam-dark rounded-lg hover:bg-black dark:bg-pink-600 dark:hover:bg-pink-700 disabled:bg-slate-400">{props.isLoading ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div> : `Generate Flashcards (${totalSelectedFiles} files)`}</button></div>
        </div>
      )}
    </Modal>
  );
};

export default AIFlashcardsHubModal;
