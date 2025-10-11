import React, { useState, useEffect, useCallback, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';

// Components
import Header from './components/Header';
import KanbanBoard from './components/KanbanBoard';
import Timer, { TimerSettings } from './components/Timer';
import LearningTipBar from './components/LearningTipBar';
import BrainDump from './components/BrainDump';
import AddTaskModal from './components/AddTaskModal';
import AIAssistantModal from './components/AIAssistantModal';
import LearningResourcesModal from './components/LearningResourcesModal';
import FlashcardsModal from './components/FlashcardsModal';
import SettingsModal from './components/SettingsModal';
import ImportFromSheetModal from './components/ImportFromSheetModal';
import ProjectManager from './components/ProjectManager';
import ProjectFilesModal from './components/ProjectFilesModal';
import UndoToast from './components/UndoToast';
import ConfirmationModal from './components/ConfirmationModal';
import AIFlashcardsHubModal from './components/AIFlashcardsHubModal';
import EditDeckModal from './components/EditDeckModal';
import SavePromptModal from './components/SavePromptModal';

// Types
import {
  Task,
  TaskStatus,
  Priority,
  AIAssistantMode,
  ResourceType,
  Subtask,
  Flashcard,
  FlashcardDeck,
  FlashcardReviewStatus,
  Project,
  ProjectFile,
  LastDeletedTaskInfo,
  PromptTemplate,
} from './types';

// Services
import * as geminiService from './services/geminiService';
import * as googleSheetService from './services/googleSheetService';

// Utils & DB
import * as idb from './utils/idb';
import { dataUrlToFile } from './utils/fileUtils';

// Local Storage Keys
const LOCAL_STORAGE_PREFIX = 'studyjam-';
const PROJECTS_KEY = `${LOCAL_STORAGE_PREFIX}projects`;
const ACTIVE_PROJECT_ID_KEY = `${LOCAL_STORAGE_PREFIX}activeProjectId`;
const TIMER_SETTINGS_KEY = `${LOCAL_STORAGE_PREFIX}timerSettings`;
const POMODOROS_KEY = `${LOCAL_STORAGE_PREFIX}pomodoros`;
const BRAIN_DUMP_NOTES_KEY = `${LOCAL_STORAGE_PREFIX}brainDumpNotes`;
const THEME_KEY = `${LOCAL_STORAGE_PREFIX}theme`;

const App: React.FC = () => {
    // UI State
    const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem(THEME_KEY) as 'light' | 'dark') || 'light');
    const [isAppLoading, setIsAppLoading] = useState(true);

    // Project & Data State
    const [projects, setProjects] = useState<Project[]>([]);
    const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

    // Modal States
    const [modal, setModal] = useState<string | null>(null);
    const [studyingDeck, setStudyingDeck] = useState<FlashcardDeck | null>(null);
    const [editingDeck, setEditingDeck] = useState<FlashcardDeck | null>(null);
    const [isSavePromptModalOpen, setIsSavePromptModalOpen] = useState(false);
    const [promptToSave, setPromptToSave] = useState<{ body: string } | null>(null);


    // AI Assistant State
    const [aiAssistantMode, setAIAssistantMode] = useState<AIAssistantMode>('breakdown');
    const [aiAssistantTask, setAIAssistantTask] = useState<Task | null>(null);
    const [isAILoading, setIsAILoading] = useState(false);
    const [aiContent, setAIContent] = useState<string | string[] | null>(null);
    const [sprintGenError, setSprintGenError] = useState<string | null>(null);
    const [flashcardGenError, setFlashcardGenError] = useState<string | null>(null);

    // Timer & Focus State
    const [timerSettings, setTimerSettings] = useState<TimerSettings>({ pomodoro: 25, shortBreak: 5, exam: 90, promptForRitual: true, enableNotifications: false });
    const [pomodoros, setPomodoros] = useState(0);
    const [brainDumpNotes, setBrainDumpNotes] = useState('');

    // Undo & Confirmation State
    const [lastDeletedTask, setLastDeletedTask] = useState<LastDeletedTaskInfo | null>(null);
    const undoTimeoutRef = useRef<number | null>(null);
    const [confirmation, setConfirmation] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);
    
    // Flashcard MathJax Rendering State
    const [isRenderingMath, setIsRenderingMath] = useState(false);

    // Derived State
    const activeProject = projects.find(p => p.id === activeProjectId) || null;
    const activeTasks = activeProject?.tasks || [];

    // Effects for hydration from localStorage
    useEffect(() => {
        try {
            let storedProjects = JSON.parse(localStorage.getItem(PROJECTS_KEY) || '[]');
            if (storedProjects.length === 0) {
                const defaultProject: Project = { id: uuidv4(), name: 'My First Project', tasks: [], files: [], flashcardDecks: [], promptTemplates: [] };
                storedProjects = [defaultProject];
                setActiveProjectId(defaultProject.id);
            } else {
                const storedActiveId = localStorage.getItem(ACTIVE_PROJECT_ID_KEY);
                const activeIdExists = storedProjects.some((p: Project) => p.id === storedActiveId);
                setActiveProjectId(activeIdExists ? storedActiveId : storedProjects[0].id);
            }
            // Data migration for new features
            const migratedProjects = storedProjects.map((p: Project) => ({
                ...p,
                promptTemplates: p.promptTemplates || [],
                flashcardDecks: (p.flashcardDecks || []).map(deck => ({
                    ...deck,
                    flashcards: (deck.flashcards || []).map(card => ({
                        ...card,
                        id: card.id || uuidv4(),
                        reviewStatus: card.reviewStatus || FlashcardReviewStatus.New
                    }))
                }))
            }));
            setProjects(migratedProjects);

            setTimerSettings(JSON.parse(localStorage.getItem(TIMER_SETTINGS_KEY) || JSON.stringify(timerSettings)));
            setPomodoros(JSON.parse(localStorage.getItem(POMODOROS_KEY) || '0'));
            setBrainDumpNotes(localStorage.getItem(BRAIN_DUMP_NOTES_KEY) || '');
        } catch (error) {
            console.error("Failed to load state from localStorage", error);
        } finally {
            setIsAppLoading(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Effects for persistence to localStorage
    useEffect(() => {
        if (!isAppLoading) localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
    }, [projects, isAppLoading]);

    useEffect(() => {
        if (activeProjectId) localStorage.setItem(ACTIVE_PROJECT_ID_KEY, activeProjectId);
    }, [activeProjectId]);

    useEffect(() => { localStorage.setItem(TIMER_SETTINGS_KEY, JSON.stringify(timerSettings)); }, [timerSettings]);
    useEffect(() => { localStorage.setItem(POMODOROS_KEY, JSON.stringify(pomodoros)); }, [pomodoros]);
    useEffect(() => { localStorage.setItem(BRAIN_DUMP_NOTES_KEY, brainDumpNotes); }, [brainDumpNotes]);

    // Theme effect
    useEffect(() => {
        if (theme === 'dark') {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
        localStorage.setItem(THEME_KEY, theme);
    }, [theme]);

    const updateProject = useCallback((projectId: string, updates: Partial<Project>) => {
        setProjects(prev => prev.map(p => p.id === projectId ? { ...p, ...updates } : p));
    }, []);

    const updateActiveProject = useCallback((updates: Partial<Project>) => {
        if (activeProjectId) {
            updateProject(activeProjectId, updates);
        }
    }, [activeProjectId, updateProject]);

    // Handlers
    const handleToggleTheme = () => setTheme(prev => prev === 'light' ? 'dark' : 'light');

    const handleAddTask = (taskData: Omit<Task, 'id' | 'status'>) => {
        if (!activeProject) return;
        const newOrder = activeProject.tasks.filter(t => t.status === TaskStatus.ToDo).length;
        const newTask: Task = { ...taskData, id: uuidv4(), status: TaskStatus.ToDo, order: newOrder };
        updateActiveProject({ tasks: [...activeTasks, newTask] });
        setModal(null);
    };

    const handleUpdateTask = (taskId: string, updates: Partial<Task>) => {
        updateActiveProject({ tasks: activeTasks.map(t => t.id === taskId ? { ...t, ...updates } : t) });
    };
    
    const handleTaskDrop = (draggedTaskId: string, targetTaskId: string | null, newStatus: TaskStatus) => {
        const tasksCopy = [...activeTasks];
        const draggedTask = tasksCopy.find(t => t.id === draggedTaskId);
        if (!draggedTask) return;

        const oldStatus = draggedTask.status;
        draggedTask.status = newStatus;

        // Remove from old position
        tasksCopy.splice(tasksCopy.findIndex(t => t.id === draggedTaskId), 1);

        // Find new index
        let targetIndex = -1;
        if (targetTaskId) {
            targetIndex = tasksCopy.findIndex(t => t.id === targetTaskId);
        } else {
            // If no target, add to the end of the new column's list
            const columnTasks = tasksCopy.filter(t => t.status === newStatus);
            targetIndex = tasksCopy.length - columnTasks.length;
        }

        // Insert at new position
        tasksCopy.splice(targetIndex, 0, draggedTask);

        // Re-order tasks in both columns
        const reorderedTasks = tasksCopy.map(t => {
            const oldColumnTasks = tasksCopy.filter(task => task.status === oldStatus).map((task, index) => ({ ...task, order: index }));
            const newColumnTasks = tasksCopy.filter(task => task.status === newStatus).map((task, index) => ({ ...task, order: index }));

            const updatedOld = oldColumnTasks.find(ut => ut.id === t.id);
            if (updatedOld) return updatedOld;

            const updatedNew = newColumnTasks.find(ut => ut.id === t.id);
            if (updatedNew) return updatedNew;
            
            return t;
        });

        updateActiveProject({ tasks: reorderedTasks });
    };


    const handleDeleteTask = (taskId: string) => {
        const taskToDelete = activeTasks.find(t => t.id === taskId);
        if (taskToDelete) {
            const taskIndex = activeTasks.filter(t => t.status === taskToDelete.status).findIndex(t => t.id === taskId);
            setLastDeletedTask({ task: taskToDelete, originalStatus: taskToDelete.status, originalIndex: taskIndex });
            updateActiveProject({ tasks: activeTasks.filter(t => t.id !== taskId) });
            if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
            undoTimeoutRef.current = window.setTimeout(() => setLastDeletedTask(null), 5000);
        }
    };

    const handleUndoDelete = () => {
        if (lastDeletedTask) {
            const tasksCopy = [...activeTasks];
            tasksCopy.splice(lastDeletedTask.originalIndex, 0, lastDeletedTask.task);
            updateActiveProject({ tasks: tasksCopy });
            setLastDeletedTask(null);
            if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current);
        }
    };
    
    const handleAddSubtask = (taskId: string, subtaskText: string) => {
        const newSubtask: Subtask = { id: uuidv4(), text: subtaskText, completed: false };
        const task = activeTasks.find(t => t.id === taskId);
        if (task) {
            const subtasks = [...(task.subtasks || []), newSubtask];
            handleUpdateTask(taskId, { subtasks });
        }
    };
    
    const handleToggleSubtask = (taskId: string, subtaskId: string) => {
        const task = activeTasks.find(t => t.id === taskId);
        if (task && task.subtasks) {
            const subtasks = task.subtasks.map(st => st.id === subtaskId ? { ...st, completed: !st.completed } : st);
            handleUpdateTask(taskId, { subtasks });
        }
    };
    
    const handleUpdateSubtask = (taskId: string, subtaskId: string, updates: Partial<Subtask>) => {
        const task = activeTasks.find(t => t.id === taskId);
        if (task && task.subtasks) {
            const subtasks = task.subtasks.map(st => st.id === subtaskId ? { ...st, ...updates } : st);
            handleUpdateTask(taskId, { subtasks });
        }
    };
    
    const handleOpenAIAssistant = (mode: AIAssistantMode, task: Task) => {
        setAIContent(null);
        setAIAssistantMode(mode);
        setAIAssistantTask(task);
        setModal('aiAssistant');
    };

    const handleAIAssistantSubmit = async () => {
        if (!aiAssistantTask) return;
        setIsAILoading(true);
        setAIContent(null);
        try {
            if (aiAssistantMode === 'breakdown') {
                const result = await geminiService.generateTaskBreakdown(aiAssistantTask.title, aiAssistantTask.description);
                setAIContent(result);
            } else if (aiAssistantMode === 'tips') {
                const result = await geminiService.generateLearningTips(aiAssistantTask.title);
                setAIContent(result);
            } else if (aiAssistantMode === 'firstStep') {
                const result = await geminiService.generateFirstStep(aiAssistantTask.title, aiAssistantTask.description);
                setAIContent(result);
            }
        } catch (error) {
            console.error("AI Assistant Error:", error);
            alert("An error occurred while communicating with the AI. Please try again.");
        } finally {
            setIsAILoading(false);
        }
    };
    
    const handleAddSubtasksFromAI = (subtasks: string[]) => {
        if (aiAssistantTask) {
            const newSubtasks: Subtask[] = subtasks.map(text => ({ id: uuidv4(), text, completed: false }));
            const existingSubtasks = aiAssistantTask.subtasks || [];
            handleUpdateTask(aiAssistantTask.id, { subtasks: [...existingSubtasks, ...newSubtasks] });
            setModal(null);
        }
    };

    const handleAddFirstStepFromAI = (step: string) => {
        if (aiAssistantTask) {
            const newSubtask: Subtask = { id: uuidv4(), text: step, completed: false };
            const existingSubtasks = aiAssistantTask.subtasks || [];
            handleUpdateTask(aiAssistantTask.id, { subtasks: [newSubtask, ...existingSubtasks] });
            setModal(null);
        }
    };

    const handleGenerateStudySprint = async (topic: string, duration: number, resources: ResourceType[], files: File[], linkFiles: ProjectFile[]) => {
        setIsAILoading(true);
        setSprintGenError(null);
        try {
            const sprintTasks = await geminiService.generateStudySprint(topic, duration, resources, files, linkFiles);
            const newTasks: Task[] = sprintTasks.map((sprintTask: any, index) => ({
                id: uuidv4(),
                title: sprintTask.title,
                description: sprintTask.description,
                status: TaskStatus.ToDo,
                priority: Priority.ImportantNotUrgent,
                estimatedTime: sprintTask.estimatedTime || 60,
                dueDate: sprintTask.day ? new Date(Date.now() + (sprintTask.day - 1) * 86400000).toISOString().split('T')[0] : undefined,
                order: index,
            }));
            updateActiveProject({ tasks: [...activeTasks, ...newTasks] });
            setModal(null);
        } catch (error: any) {
            console.error("Study Sprint Generation Error:", error);
            setSprintGenError(error.message || "Failed to generate study sprint.");
        } finally {
            setIsAILoading(false);
        }
    };
    
    const handleGenerateFlashcards = async (topic: string, files: File[], linkFiles: ProjectFile[]) => {
        setIsAILoading(true);
        setFlashcardGenError(null);
        try {
            let generatedCards = await geminiService.generateFlashcards(topic, files, linkFiles);
            generatedCards = await geminiService.verifyAndCorrectFlashcards(generatedCards);

            const newDeck: FlashcardDeck = {
                id: uuidv4(),
                name: topic,
                flashcards: generatedCards,
                createdAt: new Date().toISOString(),
            };
            
            const decks = activeProject?.flashcardDecks || [];
            updateActiveProject({ flashcardDecks: [...decks, newDeck] });
            setModal(null); // Close generator hub
            setStudyingDeck(newDeck); // Open study modal with new deck
            setModal('flashcards');

        } catch (error: any) {
            console.error("Flashcard Generation Error:", error);
            setFlashcardGenError(error.message || "Failed to generate flashcards.");
        } finally {
            setIsAILoading(false);
        }
    };

    const handleForceRenderMath = async () => {
        if (studyingDeck) {
            setIsRenderingMath(true);
            try {
                const correctedCards = await geminiService.verifyAndCorrectFlashcards(studyingDeck.flashcards);
                const updatedDeck = { ...studyingDeck, flashcards: correctedCards };
                
                const decks = activeProject?.flashcardDecks || [];
                const updatedDecks = decks.map(d => d.id === updatedDeck.id ? updatedDeck : d);
                updateActiveProject({ flashcardDecks: updatedDecks });
                
                setStudyingDeck(updatedDeck);
            } catch (error) {
                console.error("Failed to verify and correct flashcards:", error);
            } finally {
                setIsRenderingMath(false);
            }
        }
    };

    const handleUpdateFlashcardStatus = (deckId: string, cardId: string, status: FlashcardReviewStatus) => {
        const decks = activeProject?.flashcardDecks || [];
        const deck = decks.find(d => d.id === deckId);
        if (deck) {
            const updatedCards = deck.flashcards.map(c => c.id === cardId ? { ...c, reviewStatus: status } : c);
            const updatedDeck = { ...deck, flashcards: updatedCards };
            const updatedDecks = decks.map(d => d.id === deckId ? updatedDeck : d);
            updateActiveProject({ flashcardDecks: updatedDecks });
            if (studyingDeck?.id === deckId) {
                setStudyingDeck(updatedDeck);
            }
        }
    };

    const handleImportFromSheet = (tasks: Omit<Task, 'id'>[]) => {
        const newTasks: Task[] = tasks.map((task, index) => ({
            ...task,
            id: uuidv4(),
            order: (activeTasks.filter(t => t.status === task.status).length) + index
        }));
        updateActiveProject({ tasks: [...activeTasks, ...newTasks] });
        setModal(null);
    };

    // Project Management
    const handleSwitchProject = (projectId: string) => setActiveProjectId(projectId);

    const handleAddProject = (name: string) => {
        const newProject: Project = { id: uuidv4(), name, tasks: [], files: [], flashcardDecks: [], promptTemplates: [] };
        setProjects(prev => [...prev, newProject]);
        setActiveProjectId(newProject.id);
    };

    const handleRenameProject = (projectId: string, newName: string) => {
        setProjects(prev => prev.map(p => p.id === projectId ? { ...p, name: newName } : p));
    };

    const handleDeleteProject = (projectId: string) => {
        if (projects.length <= 1) {
            alert("Cannot delete the only project.");
            return;
        }
        setConfirmation({
            title: "Delete Project?",
            message: `Are you sure you want to delete this project and all its tasks, files, and flashcards? This action cannot be undone.`,
            onConfirm: () => {
                const projectToDelete = projects.find(p => p.id === projectId);
                if (projectToDelete) {
                    const fileIdsToDelete = projectToDelete.files.filter(f => f.sourceType === 'local').map(f => f.id);
                    idb.clearFiles(fileIdsToDelete);
                }
                const remainingProjects = projects.filter(p => p.id !== projectId);
                setProjects(remainingProjects);
                if (activeProjectId === projectId) {
                    setActiveProjectId(remainingProjects[0].id);
                }
            }
        });
    };

    const handleTriggerProjectImport = () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = async (e) => {
            const file = (e.target as HTMLInputElement).files?.[0];
            if (file) {
                const text = await file.text();
                try {
                    const importedProject: Project = JSON.parse(text);
                    
                    // Sanitize and re-ID to avoid conflicts
                    const newId = uuidv4();
                    importedProject.id = newId;
                    importedProject.tasks = importedProject.tasks.map(t => ({...t, id: uuidv4()}));
                    
                    // Import files
                    const newFiles = await Promise.all(importedProject.files.map(async (f) => {
                        const newFileId = uuidv4();
                        if (f.sourceType === 'local' && f.dataUrl) {
                            const newFileObject = await dataUrlToFile(f.dataUrl, f.name, f.type);
                            await idb.setFile(newFileId, newFileObject);
                        }
                        return {...f, id: newFileId};
                    }));
                    importedProject.files = newFiles;

                    setProjects(prev => [...prev, importedProject]);
                    setActiveProjectId(newId);
                } catch (err) {
                    alert("Failed to import project file. It might be corrupted.");
                    console.error(err);
                }
            }
        };
        input.click();
    };

    // Project Files
    const handleAddFiles = async (files: FileList) => {
        if (!activeProject) return;
        const newProjectFiles: ProjectFile[] = await Promise.all(Array.from(files).map(async file => {
            const fileId = uuidv4();
            await idb.setFile(fileId, file);
            return {
                id: fileId,
                name: file.name,
                type: file.type,
                size: file.size,
                sourceType: 'local' as 'local',
            };
        }));
        updateActiveProject({ files: [...activeProject.files, ...newProjectFiles] });
    };

    const handleAddLinkFile = (url: string, name: string) => {
        if (!activeProject) return;
        const newFile: ProjectFile = {
            id: url,
            name: name,
            type: 'link',
            size: 0,
            sourceType: 'link',
            url: url,
        };
        updateActiveProject({ files: [...activeProject.files, newFile] });
    };

    const handleDeleteFile = (fileId: string) => {
        if (!activeProject) return;
        const fileToDelete = activeProject.files.find(f => f.id === fileId);
        if (fileToDelete?.sourceType === 'local') {
            idb.deleteFile(fileId);
        }
        updateActiveProject({ files: activeProject.files.filter(f => f.id !== fileId) });
    };

    // Prompt Templates
    const handleSavePromptTemplate = (title: string, tags: string[]) => {
        if (!activeProject || !promptToSave) return;
        const newTemplate: PromptTemplate = {
            id: uuidv4(),
            title,
            tags,
            body: promptToSave.body,
            isFavorite: false,
            createdAt: new Date().toISOString(),
        };
        const templates = activeProject.promptTemplates || [];
        updateActiveProject({ promptTemplates: [...templates, newTemplate] });
        setIsSavePromptModalOpen(false);
        setPromptToSave(null);
    };

    const handleUpdatePromptTemplate = (templateId: string, updates: Partial<PromptTemplate>) => {
        if (!activeProject) return;
        const templates = activeProject.promptTemplates || [];
        const updatedTemplates = templates.map(t => t.id === templateId ? { ...t, ...updates } : t);
        updateActiveProject({ promptTemplates: updatedTemplates });
    };

    const handleDeletePromptTemplate = (templateId: string) => {
        if (!activeProject) return;
        const templates = activeProject.promptTemplates || [];
        updateActiveProject({ promptTemplates: templates.filter(t => t.id !== templateId) });
    };

    // Data Management
    const handleClearAllData = () => {
        setConfirmation({
            title: "Clear All Data?",
            message: "Are you sure you want to delete ALL projects, tasks, and settings? This action cannot be undone.",
            onConfirm: () => {
                localStorage.clear();
                window.location.reload();
            }
        });
    };
    
    if (isAppLoading) {
        return <div className="bg-slate-100 dark:bg-slate-900 w-screen h-screen flex items-center justify-center text-jam-dark dark:text-slate-200">Loading StudyJam...</div>
    }

    return (
        <div className="flex flex-col h-screen bg-slate-100 dark:bg-slate-900 font-sans">
            <Header
                activeProject={activeProject}
                projects={projects}
                onSwitchProject={handleSwitchProject}
                onOpenProjectManager={() => setModal('projectManager')}
                onAddTask={() => setModal('addTask')}
                onOpenSprintGenerator={() => { setSprintGenError(null); setModal('sprintGenerator'); }}
                onOpenAIFlashcardsHub={() => setModal('aiFlashcardsHub')}
                onOpenImportModal={() => setModal('importSheet')}
                onTriggerProjectImport={handleTriggerProjectImport}
                onOpenProjectFilesModal={() => setModal('projectFiles')}
                onOpenSettings={() => setModal('settings')}
                theme={theme}
                onToggleTheme={handleToggleTheme}
            />
            
            <LearningTipBar />

            <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
                <div className="lg:col-span-2">
                    {activeProject ? (
                        <KanbanBoard
                            tasks={activeTasks}
                            onTaskDrop={handleTaskDrop}
                            onDeleteTask={handleDeleteTask}
                            onAddSubtask={handleAddSubtask}
                            onToggleSubtask={handleToggleSubtask}
                            onUpdateSubtask={handleUpdateSubtask}
                            onUpdateTask={handleUpdateTask}
                            onUpdateTaskTime={(taskId, newTime) => handleUpdateTask(taskId, { estimatedTime: newTime })}
                            onUpdateTaskPriority={(taskId, newPriority) => handleUpdateTask(taskId, { priority: newPriority })}
                            onUpdateTaskDueDate={(taskId, newDueDate) => handleUpdateTask(taskId, { dueDate: newDueDate })}
                            onOpenAIAssistant={handleOpenAIAssistant}
                            onOpenFlashcardTask={(deck) => { setStudyingDeck(deck); setModal('flashcards'); }}
                        />
                    ) : (
                        <div className="text-center p-10">No project selected.</div>
                    )}
                </div>

                <div className="space-y-6">
                    <Timer settings={timerSettings} onSettingsChange={setTimerSettings} pomodoros={pomodoros} onPomodorosChange={setPomodoros} />
                    <BrainDump notes={brainDumpNotes} onNotesChange={setBrainDumpNotes} />
                </div>
              </div>
            </main>

            {modal === 'addTask' && (
                <AddTaskModal onClose={() => setModal(null)} onAddTask={handleAddTask} />
            )}

            {modal === 'aiAssistant' && (
                <AIAssistantModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    mode={aiAssistantMode}
                    task={aiAssistantTask}
                    isLoading={isAILoading}
                    content={aiContent}
                    onSubmit={handleAIAssistantSubmit}
                    onAddSubtasks={handleAddSubtasksFromAI}
                    onAddFirstStep={handleAddFirstStepFromAI}
                />
            )}
            
            {modal === 'sprintGenerator' && (
                <LearningResourcesModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    onGenerate={handleGenerateStudySprint}
                    isLoading={isAILoading}
                    projectFiles={activeProject?.files || []}
                />
            )}

            {modal === 'flashcards' && studyingDeck && (
                <FlashcardsModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    deck={studyingDeck}
                    onForceRender={handleForceRenderMath}
                    isRendering={isRenderingMath}
                    onUpdateFlashcardStatus={handleUpdateFlashcardStatus}
                    maxWidth="max-w-2xl"
                />
            )}
            
            {modal === 'aiFlashcardsHub' && (
                <AIFlashcardsHubModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    decks={activeProject?.flashcardDecks || []}
                    onStudyDeck={(deck) => { setModal(null); setStudyingDeck(deck); setModal('flashcards'); }}
                    onEditDeck={(deck) => { setModal(null); setEditingDeck(deck); }}
                    onDeleteDeck={(deckId) => updateActiveProject({ flashcardDecks: activeProject?.flashcardDecks.filter(d => d.id !== deckId) })}
                    onUpdateDeckName={(deckId, newName) => {
                        const updatedDecks = activeProject?.flashcardDecks.map(d => d.id === deckId ? { ...d, name: newName } : d);
                        updateActiveProject({ flashcardDecks: updatedDecks });
                    }}
                    projectFiles={activeProject?.files || []}
                    onGenerateFlashcards={handleGenerateFlashcards}
                    isGenerating={isAILoading}
                    generationError={flashcardGenError}
                    promptTemplates={activeProject?.promptTemplates || []}
                    onOpenSavePromptModal={(body) => {
                        setPromptToSave({ body });
                        setIsSavePromptModalOpen(true);
                    }}
                    onUpdatePromptTemplate={handleUpdatePromptTemplate}
                    onDeletePromptTemplate={handleDeletePromptTemplate}
                />
            )}

            {editingDeck && (
                <EditDeckModal
                    isOpen={true}
                    onClose={() => setEditingDeck(null)}
                    deck={editingDeck}
                    onSave={(deckId, updates) => {
                        const updatedDecks = activeProject?.flashcardDecks.map(d => d.id === deckId ? { ...d, ...updates } : d);
                        updateActiveProject({ flashcardDecks: updatedDecks });
                    }}
                />
            )}

            {isSavePromptModalOpen && promptToSave && (
                <SavePromptModal
                    isOpen={true}
                    onClose={() => setIsSavePromptModalOpen(false)}
                    promptBody={promptToSave.body}
                    onSave={handleSavePromptTemplate}
                />
            )}

            {modal === 'settings' && (
                <SettingsModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    onClearAllData={handleClearAllData}
                />
            )}
            
            {modal === 'importSheet' && (
                <ImportFromSheetModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    onImport={handleImportFromSheet}
                />
            )}
            
            {modal === 'projectManager' && (
                <ProjectManager
                    isOpen={true}
                    onClose={() => setModal(null)}
                    projects={projects}
                    onAddProject={handleAddProject}
                    onRenameProject={handleRenameProject}
                    onDeleteProject={handleDeleteProject}
                />
            )}
            
            {modal === 'projectFiles' && (
                <ProjectFilesModal
                    isOpen={true}
                    onClose={() => setModal(null)}
                    files={activeProject?.files || []}
                    onAddFiles={handleAddFiles}
                    onAddLinkFile={handleAddLinkFile}
                    onDeleteFile={handleDeleteFile}
                />
            )}
            
            <UndoToast 
                lastDeletedTaskInfo={lastDeletedTask} 
                onUndo={handleUndoDelete} 
                onDismiss={() => setLastDeletedTask(null)}
            />

            {confirmation && (
                <ConfirmationModal
                    isOpen={true}
                    onClose={() => setConfirmation(null)}
                    onConfirm={() => { confirmation.onConfirm(); setConfirmation(null); }}
                    title={confirmation.title}
                    message={confirmation.message}
                />
            )}
        </div>
    );
};

export default App;