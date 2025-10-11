export enum Priority {
  UrgentImportant = 'Urgent & Important',
  ImportantNotUrgent = 'Important, Not Urgent',
  UrgentNotImportant = 'Urgent, Not Important',
  NotUrgentNotImportant = 'Not Urgent, Not Important',
}

export enum TaskStatus {
  ToDo = 'To Do',
  InProgress = 'In Progress',
  Done = 'Done',
}

export enum ResourceType {
  LearningMaterial = 'Learning Material',
  CourseExercises = 'Course Exercises',
  OldTest = 'Old Test Questions',
}

export enum FlashcardReviewStatus {
  New = 'New',
  NeedsReview = 'Needs Review',
  Learned = 'Learned',
}

export interface Subtask {
  id: string;
  text: string;
  completed: boolean;
}

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
  reviewStatus: FlashcardReviewStatus;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: Priority;
  estimatedTime: number; // in minutes
  dueDate?: string; // YYYY-MM-DD
  subtasks?: Subtask[];
  flashcards?: Flashcard[];
  order?: number; // for ordering within a column
}

export interface FlashcardDeck {
  id: string;
  name: string;
  flashcards: Flashcard[];
  createdAt: string; // ISO string
}

export type AIAssistantMode = 'breakdown' | 'tips' | 'firstStep';

export interface ProjectFile {
  id: string; // uuid for local, url for links
  name: string;
  type: string; // mime type
  size: number; // in bytes
  sourceType: 'local' | 'link';
  url?: string;
  dataUrl?: string; // For exporting local files
}

export interface PromptTemplate {
  id: string;
  title: string;
  body: string; // The actual prompt text
  tags: string[];
  isFavorite: boolean;
  createdAt: string; // ISO string
  lastUsedAt?: string; // ISO string
}

export interface Project {
  id: string;
  name: string;
  tasks: Task[];
  files: ProjectFile[];
  flashcardDecks: FlashcardDeck[];
  promptTemplates: PromptTemplate[];
}

export interface LastDeletedTaskInfo {
  task: Task;
  originalStatus: TaskStatus;
  originalIndex: number;
}