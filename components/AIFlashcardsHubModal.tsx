import React, { useState, useMemo, useRef } from 'react';
import Modal from './Modal';
import { FlashcardDeck, ProjectFile, PromptTemplate } from '../types';
import { getFileIcon } from '../utils/fileUtils';
import { getFile } from '../utils/idb';
import { generatePromptSuggestions } from '../services/geminiService';

type Tab = 'decks' | 'generate' | 'prompts';
type SortKey = 'createdAt' | 'lastUsedAt' | 'isFavorite';


interface AIFlashcardsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Decks props
  decks: FlashcardDeck[];
  onStudyDeck: (deck: FlashcardDeck) => void;
  onEditDeck: (deck: FlashcardDeck) => void;
  onDeleteDeck: (deckId: string) => void;
  onUpdateDeckName: (deckId: string, newName: string) => void;
  // Generator props
  projectFiles: ProjectFile[];
  onGenerateFlashcards: (topic: string, files: File[], linkFiles: ProjectFile[]) => void;
  isGenerating: boolean;
  generationError: string | null;
  // Saved Prompts props
  promptTemplates: PromptTemplate[];
  onOpenSavePromptModal: (body: string) => void;
  onUpdatePromptTemplate: (templateId: string, updates: Partial<PromptTemplate>) => void;
  onDeletePromptTemplate: (templateId: string) => void;
}

const TabButton: React.FC<{ name: string; count: number; active: boolean; onClick: () => void }> = ({ name, count, active, onClick }) => (
    <button
        onClick={onClick}
        className={`flex-1 p-3 text-sm font-semibold text-center border-b-2 transition-colors ${
            active
            ? 'border-pink-500 text-pink-600 dark:text-pink-400'
            : 'border-transparent text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700/50 hover:text-slate-700 dark:hover:text-slate-200'
        }`}
    >
        {name} <span className="text-xs bg-slate-200 dark:bg-slate-700 rounded-full px-1.5 py-0.5">{count}</span>
    </button>
);


const AIFlashcardsHubModal: React.FC<AIFlashcardsHubModalProps> = (props) => {
    const [activeTab, setActiveTab] = useState<Tab>('decks');
    
    // Decks Tab State
    const [deckSearch, setDeckSearch] = useState('');

    // Generate Tab State
    const [topic, setTopic] = useState('');
    const [tempFiles, setTempFiles] = useState<File[]>([]);
    const [selectedProjectFileIds, setSelectedProjectFileIds] = useState<string[]>([]);
    const [promptSuggestions, setPromptSuggestions] = useState<string[]>([]);
    const [isSuggesting, setIsSuggesting] = useState(false);
    const [suggestionError, setSuggestionError] = useState<string | null>(null);
    const [copiedSuggestion, setCopiedSuggestion] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Prompts Tab State
    const [promptSearch, setPromptSearch] = useState('');
    const [promptSort, setPromptSort] = useState<SortKey>('createdAt');

    const filteredDecks = useMemo(() => 
        props.decks.filter(deck => deck.name.toLowerCase().includes(deckSearch.toLowerCase()))
    , [props.decks, deckSearch]);

    const sortedAndFilteredPrompts = useMemo(() => {
        const templates = [...props.promptTemplates];
        templates.sort((a, b) => {
            if (promptSort === 'isFavorite') return (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0);
            const dateA = new Date(promptSort === 'lastUsedAt' ? a.lastUsedAt || a.createdAt : a.createdAt).getTime();
            const dateB = new Date(promptSort === 'lastUsedAt' ? b.lastUsedAt || b.createdAt : b.createdAt).getTime();
            return dateB - dateA;
        });
        return templates.filter(p => p.title.toLowerCase().includes(promptSearch.toLowerCase()));
    }, [props.promptTemplates, promptSearch, promptSort]);


    const handleApplyPrompt = (prompt: PromptTemplate) => {
        setTopic(prompt.body);
        props.onUpdatePromptTemplate(prompt.id, { lastUsedAt: new Date().toISOString() });
        setActiveTab('generate');
    };

    const handleGenerateSubmit = async () => {
        if (!topic.trim()) return;
        
        const selectedProjectFiles = props.projectFiles.filter(pf => selectedProjectFileIds.includes(pf.id));
        const localProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'local');
        const linkProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'link');
        
        const filesFromProject = await Promise.all(
          localProjectFiles.map(async (pf) => {
            const blob = await getFile(pf.id);
            if (!blob) return null;
            return new File([blob], pf.name, { type: pf.type });
          })
        );
        
        const allFiles = [...tempFiles, ...filesFromProject.filter((f): f is File => f !== null)];
        props.onGenerateFlashcards(topic, allFiles, linkProjectFiles);
    };
    
    const handleSuggestPrompts = async () => {
        setIsSuggesting(true);
        setSuggestionError(null);
        setPromptSuggestions([]);
        try {
            const selectedProjectFiles = props.projectFiles.filter(pf => selectedProjectFileIds.includes(pf.id));
            const filesFromProject = await Promise.all(
              selectedProjectFiles.filter(pf => pf.sourceType === 'local').map(async (pf) => {
                const blob = await getFile(pf.id);
                return blob ? new File([blob], pf.name, { type: pf.type }) : null;
              })
            );
            const allFiles = [...tempFiles, ...filesFromProject.filter((f): f is File => f !== null)];
            const linkProjectFiles = selectedProjectFiles.filter(pf => pf.sourceType === 'link');
            const suggestions = await generatePromptSuggestions(allFiles, linkProjectFiles);
            setPromptSuggestions(suggestions);
        } catch(e: any) {
            setSuggestionError(e.message || "An unknown error occurred.");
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
    
    const handleClose = () => {
        // Reset local state on close to ensure it's fresh next time
        setActiveTab('decks');
        setDeckSearch('');
        setTopic('');
        setTempFiles([]);
        setSelectedProjectFileIds([]);
        setPromptSuggestions([]);
        setSuggestionError(null);
        setPromptSearch('');
        setPromptSort('createdAt');
        props.onClose();
    };

    const totalSelectedFiles = tempFiles.length + selectedProjectFileIds.length;

    return (
        <Modal isOpen={props.isOpen} onClose={handleClose} title="AI Flashcards Hub" maxWidth="max-w-3xl">
            <div className="flex border-b border-jam-border dark:border-slate-700">
                <TabButton name="My Decks" count={props.decks.length} active={activeTab === 'decks'} onClick={() => setActiveTab('decks')} />
                <TabButton name="Generate New" count={0} active={activeTab === 'generate'} onClick={() => setActiveTab('generate')} />
                <TabButton name="Saved Prompts" count={props.promptTemplates.length} active={activeTab === 'prompts'} onClick={() => setActiveTab('prompts')} />
            </div>

            <div className="pt-4 min-h-[400px]">
                {/* My Decks Tab */}
                {activeTab === 'decks' && (
                    <div className="space-y-3">
                        <input type="search" placeholder="Search decks..." value={deckSearch} onChange={e => setDeckSearch(e.target.value)} className="w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md py-2 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-pink-500" />
                        <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
                           {filteredDecks.length > 0 ? filteredDecks.map(deck => (
                                <div key={deck.id} className="group flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-900/50 rounded-md hover:bg-slate-100 dark:hover:bg-slate-700/50">
                                    <div className="flex-1 min-w-0 mr-2">
                                        <p className="text-sm font-semibold text-jam-dark dark:text-slate-200 truncate" title={deck.name}>{deck.name}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">{deck.flashcards.length} cards &bull; Created {new Date(deck.createdAt).toLocaleDateString()}</p>
                                    </div>
                                    <div className="flex items-center flex-shrink-0 space-x-1">
                                        <button onClick={() => props.onStudyDeck(deck)} className="px-3 py-1.5 text-xs font-bold text-white bg-jam-blue rounded-md hover:bg-blue-600 dark:bg-pink-600 dark:hover:bg-pink-700">Study</button>
                                        <button onClick={() => props.onEditDeck(deck)} title="Edit Deck" className="p-1.5 text-slate-500 dark:text-slate-400 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path d="M11.355 2.203a.75.75 0 0 1 1.06 0l1.182 1.182a.75.75 0 0 1 0 1.06L6.415 12.627a2.251 2.251 0 0 1-1.009.586l-2.433.608a.75.75 0 0 1-.92-.92l.608-2.433a2.251 2.251 0 0 1 .586-1.009L11.355 2.203ZM12.25 4.5l-6.87 6.87a.75.75 0 0 0-.196.336l-.405 1.623 1.623-.405a.75.75 0 0 0 .336-.196L13.5 5.75 12.25 4.5Z" /></svg></button>
                                        <button onClick={() => props.onDeleteDeck(deck.id)} title="Delete Deck" className="p-1.5 text-slate-500 dark:text-slate-400 rounded-md hover:bg-red-100 dark:hover:bg-red-900/50 hover:text-red-600 dark:hover:text-red-300"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M5 3.25A2.25 2.25 0 0 1 7.25 1h1.5A2.25 2.25 0 0 1 11 3.25v.5h-6v-.5Zm-1.5.5v.5A2.25 2.25 0 0 0 5.75 6h4.5A2.25 2.25 0 0 0 12.5 4.25v-.5h-9Z" clipRule="evenodd" /><path fillRule="evenodd" d="M4.5 6.5A.75.75 0 0 0 3.75 7.25v6.5c0 .414.336.75.75.75h7.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-7.5Z" clipRule="evenodd" /></svg></button>
                                    </div>
                                </div>
                           )) : <div className="text-center py-10"><p className="text-sm text-slate-500 dark:text-slate-400">No decks found. Go to the "Generate New" tab to create one.</p></div>}
                        </div>
                    </div>
                )}

                {/* Generate New Tab */}
                {activeTab === 'generate' && (
                    <div className="space-y-4">
                        {/* Topic Input & Suggestions */}
                        <div>
                            <label htmlFor="flashcard-topic" className="block text-sm font-medium text-slate-600 dark:text-slate-300">Prompt / Topic</label>
                            <div className="flex items-center space-x-2 mt-1">
                                <input type="text" id="flashcard-topic" value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g., Key Concepts in Photosynthesis" className="block w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md shadow-sm py-2 px-3 text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-pink-500 sm:text-sm" />
                                <button onClick={() => props.onOpenSavePromptModal(topic)} disabled={!topic.trim()} title="Save this prompt" className="p-2 rounded-md border border-jam-border dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path d="M2 2.5A2.5 2.5 0 0 1 4.5 0h5A2.5 2.5 0 0 1 12 2.5v2.25a.75.75 0 0 1-1.5 0V2.5a1 1 0 0 0-1-1h-5a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V9.75a.75.75 0 0 1 1.5 0V13.5A2.5 2.5 0 0 1 9.5 16h-5A2.5 2.5 0 0 1 2 13.5v-11Z" /><path d="M14.5 4.5a.75.75 0 0 0-1.5 0v2.5h-2.5a.75.75 0 0 0 0 1.5h2.5v2.5a.75.75 0 0 0 1.5 0v-2.5h2.5a.75.75 0 0 0 0-1.5h-2.5V4.5Z" /></svg></button>
                                <button onClick={handleSuggestPrompts} disabled={isSuggesting || totalSelectedFiles === 0} title="Suggest prompts from files" className="p-2 rounded-md border border-jam-border dark:border-slate-600 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50">{isSuggesting ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-slate-500"></div> : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path d="M8 1.75a2.25 2.25 0 0 0-2.25 2.25c0 1.223.99 3.03 2.055 4.794a.75.75 0 0 0 1.39 0C10.26 7.03 11.25 5.223 11.25 4A2.25 2.25 0 0 0 8 1.75Z" /><path d="M3.75 8a4.25 4.25 0 0 0 4.25 4.25A4.25 4.25 0 0 0 12.25 8a.75.75 0 0 0-1.5 0 2.75 2.75 0 0 1-2.75 2.75A2.75 2.75 0 0 1 5.25 8a.75.75 0 0 0-1.5 0Z" /><path d="M5.5 13.25a.75.75 0 0 0 0 1.5h5a.75.75 0 0 0 0-1.5h-5Z" /></svg>}</button>
                            </div>
                        </div>
                        {/* Prompt Suggestions List */}
                        {promptSuggestions.length > 0 && <div className="space-y-2 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-md border border-jam-border dark:border-slate-700">{promptSuggestions.map((s, i) => <div key={i} className="flex items-center justify-between text-sm p-2 rounded-md bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700/50"><span className="mr-2">{s}</span><button onClick={() => handleCopySuggestion(s)} className="text-slate-400 hover:text-pink-500">{copiedSuggestion === s ? <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4 text-green-500"><path fillRule="evenodd" d="M13.86 3.14a.75.75 0 0 1 .14 1.052l-8 10.5a.75.75 0 0 1-1.192-.001l-4.5-4.5a.75.75 0 0 1 1.06-1.06L5.5 12.812l7.31-9.618a.75.75 0 0 1 1.052-.14Z" clipRule="evenodd" /></svg> : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path d="M5.5 1.75A1.75 1.75 0 0 1 7.25 0h4.5A1.75 1.75 0 0 1 13.5 1.75v10.5A1.75 1.75 0 0 1 11.75 14h-4.5A1.75 1.75 0 0 1 5.5 12.25v-10.5Zm.5 0v10.5a.25.25 0 0 0 .25.25h4.5a.25.25 0 0 0 .25-.25V1.75a.25.25 0 0 0-.25-.25h-4.5a.25.25 0 0 0-.25.25Z" /><path d="M2 4.75A1.75 1.75 0 0 1 3.75 3H4a.75.75 0 0 0 0 1.5h-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h4.5a.25.25 0 0 0 .25-.25V15a.75.75 0 0 0 1.5 0v.25A1.75 1.75 0 0 1 8.75 17h-5A1.75 1.75 0 0 1 2 15.25V4.75Z" /></svg>}</button></div>)}</div>}

                        {/* File Selection */}
                        <div>
                            <p className="block text-sm font-medium text-slate-600 dark:text-slate-300">Study Materials (Optional)</p>
                            <div className="border border-jam-border dark:border-slate-700 rounded-lg mt-1">
                                <div className="p-2 bg-white/50 dark:bg-slate-900/30 max-h-40 overflow-y-auto">
                                    <input type="file" multiple ref={fileInputRef} onChange={e => setTempFiles(prev => [...prev, ...Array.from(e.target.files!)])} className="hidden" />
                                    <button onClick={() => fileInputRef.current?.click()} className="w-full text-center p-3 border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-lg hover:border-pink-500 text-xs text-slate-500 dark:text-slate-400">Upload Temporary Files</button>
                                    <div className="mt-2 space-y-1">{tempFiles.map((f, i) => <div key={i} className="text-xs p-1 bg-slate-100 dark:bg-slate-700 rounded">{f.name}</div>)}</div>
                                    <hr className="my-2 border-slate-200 dark:border-slate-700"/>
                                    <div className="space-y-1">{props.projectFiles.map(file => <label key={file.id} className="flex items-center p-1.5 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700/50 cursor-pointer"><input type="checkbox" checked={selectedProjectFileIds.includes(file.id)} onChange={() => setSelectedProjectFileIds(p => p.includes(file.id) ? p.filter(id => id !== file.id) : [...p, file.id])} className="w-4 h-4 text-pink-600 rounded focus:ring-pink-500"/><span className="ml-2 text-xl">{getFileIcon(file.type, file.url)}</span><span className="ml-2 text-sm truncate">{file.name}</span></label>)}</div>
                                </div>
                            </div>
                        </div>

                        {/* Generate Button */}
                        <div className="flex justify-end pt-2">
                          <button onClick={handleGenerateSubmit} disabled={props.isGenerating || !topic.trim()} className="w-full flex justify-center items-center px-4 py-2 text-sm font-medium text-white bg-jam-dark rounded-lg hover:bg-black dark:bg-pink-600 dark:hover:bg-pink-700 disabled:bg-slate-400 dark:disabled:bg-slate-600">
                            {props.isGenerating ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div> : `Generate Flashcards (${totalSelectedFiles} files)`}
                          </button>
                        </div>
                        {props.generationError && <p className="text-sm text-red-500">{props.generationError}</p>}
                    </div>
                )}
                
                {/* Saved Prompts Tab */}
                {activeTab === 'prompts' && (
                    <div className="space-y-3">
                         <div className="flex gap-2">
                            <input type="search" placeholder="Search prompts..." value={promptSearch} onChange={e => setPromptSearch(e.target.value)} className="w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md py-2 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-pink-500" />
                            <select value={promptSort} onChange={e => setPromptSort(e.target.value as SortKey)} className="bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md py-2 px-3 text-sm focus:outline-none focus:ring-1 focus:ring-pink-500">
                                <option value="createdAt">Recent</option>
                                <option value="lastUsedAt">Last Used</option>
                                <option value="isFavorite">Favorites</option>
                            </select>
                         </div>
                         <div className="space-y-2 max-h-80 overflow-y-auto pr-2">
                            {sortedAndFilteredPrompts.length > 0 ? sortedAndFilteredPrompts.map(p => (
                                <div key={p.id} className="group flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-900/50 rounded-md">
                                    <div className="flex items-center flex-1 min-w-0 mr-2">
                                        <button onClick={() => props.onUpdatePromptTemplate(p.id, { isFavorite: !p.isFavorite })} className="mr-2 text-slate-400 hover:text-yellow-400">{p.isFavorite ? <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4 text-yellow-400"><path fillRule="evenodd" d="M8 1.75a.75.75 0 0 1 .692.462l1.41 3.393 3.663.293a.75.75 0 0 1 .428 1.317l-2.79 2.345.83 3.8a.75.75 0 0 1-1.127.822L8 12.347l-3.11 1.94a.75.75 0 0 1-1.127-.822l.83-3.8-2.79-2.345a.75.75 0 0 1 .428-1.317l3.663-.293L7.308 2.212A.75.75 0 0 1 8 1.75Z" clipRule="evenodd" /></svg> : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M8 1.75a.75.75 0 0 1 .692.462l1.41 3.393 3.663.293a.75.75 0 0 1 .428 1.317l-2.79 2.345.83 3.8a.75.75 0 0 1-1.127.822L8 12.347l-3.11 1.94a.75.75 0 0 1-1.127-.822l.83-3.8-2.79-2.345a.75.75 0 0 1 .428-1.317l3.663-.293L7.308 2.212A.75.75 0 0 1 8 1.75Zm0 2.053-1.08 2.597a.75.75 0 0 1-.578.432l-2.858.228 2.17 1.815a.75.75 0 0 1 .25.743l-.646 2.96 2.418-1.506a.75.75 0 0 1 .78 0l2.418 1.506-.646-2.96a.75.75 0 0 1 .25-.743l2.17-1.815-2.858-.228a.75.75 0 0 1-.578-.432L8 3.803Z" clipRule="evenodd" /></svg>}</button>
                                        <div>
                                            <p className="text-sm font-semibold text-jam-dark dark:text-slate-200 truncate">{p.title}</p>
                                            <div className="text-xs text-slate-500 dark:text-slate-400">
                                                {p.tags.map(t => <span key={t} className="inline-block bg-slate-200 dark:bg-slate-700 rounded-full px-1.5 mr-1">{t}</span>)}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center flex-shrink-0 space-x-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => handleApplyPrompt(p)} className="px-3 py-1.5 text-xs font-bold text-white bg-jam-blue rounded-md hover:bg-blue-600 dark:bg-pink-600 dark:hover:bg-pink-700">Apply</button>
                                        <button onClick={() => props.onDeletePromptTemplate(p.id)} title="Delete Prompt" className="p-1.5 text-slate-500 dark:text-slate-400 rounded-md hover:bg-red-100 dark:hover:bg-red-900/50 hover:text-red-600 dark:hover:text-red-300"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M5 3.25A2.25 2.25 0 0 1 7.25 1h1.5A2.25 2.25 0 0 1 11 3.25v.5h-6v-.5Zm-1.5.5v.5A2.25 2.25 0 0 0 5.75 6h4.5A2.25 2.25 0 0 0 12.5 4.25v-.5h-9Z" clipRule="evenodd" /><path fillRule="evenodd" d="M4.5 6.5A.75.75 0 0 0 3.75 7.25v6.5c0 .414.336.75.75.75h7.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-7.5Z" clipRule="evenodd" /></svg></button>
                                    </div>
                                </div>
                            )) : <div className="text-center py-10"><p className="text-sm text-slate-500 dark:text-slate-400">No saved prompts. Save one from the "Generate New" tab.</p></div>}
                         </div>
                    </div>
                )}
            </div>
        </Modal>
    );
};

export default AIFlashcardsHubModal;