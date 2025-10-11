import React, { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import Modal from './Modal';
import { Flashcard, FlashcardDeck, FlashcardReviewStatus } from '../types';

interface EditDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
  deck: FlashcardDeck;
  onSave: (deckId: string, updates: Partial<Pick<FlashcardDeck, 'name' | 'flashcards'>>) => void;
}

const EditDeckModal: React.FC<EditDeckModalProps> = ({ isOpen, onClose, deck, onSave }) => {
  const [name, setName] = useState(deck.name);
  const [cards, setCards] = useState<Flashcard[]>(deck.flashcards);

  const handleCardChange = (cardId: string, field: 'question' | 'answer', value: string) => {
    setCards(currentCards =>
      currentCards.map(card =>
        card.id === cardId ? { ...card, [field]: value } : card
      )
    );
  };

  const handleDeleteCard = (cardId: string) => {
    setCards(currentCards => currentCards.filter(card => card.id !== cardId));
  };

  const handleAddCard = () => {
    const newCard: Flashcard = {
      id: uuidv4(),
      question: '',
      answer: '',
      reviewStatus: FlashcardReviewStatus.New,
    };
    setCards(currentCards => [...currentCards, newCard]);
  };

  const handleSaveChanges = () => {
    onSave(deck.id, { name, flashcards: cards });
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Edit Flashcard Deck" maxWidth="max-w-3xl">
      <div className="space-y-4">
        <div>
          <label htmlFor="deck-name" className="block text-sm font-medium text-slate-600 dark:text-slate-300">Deck Name</label>
          <input
            type="text"
            id="deck-name"
            value={name}
            onChange={e => setName(e.target.value)}
            className="mt-1 block w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md shadow-sm py-2 px-3 text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-jam-blue dark:focus:ring-pink-500 sm:text-sm"
          />
        </div>

        <div className="border-t border-jam-border dark:border-slate-700 pt-4">
          <h3 className="text-md font-semibold text-jam-dark dark:text-slate-200 mb-2">Cards ({cards.length})</h3>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
            {cards.map((card, index) => (
              <div key={card.id} className="p-3 bg-slate-100 dark:bg-slate-900/50 rounded-lg border border-jam-border dark:border-slate-700">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">Card {index + 1}</span>
                    <button onClick={() => handleDeleteCard(card.id)} className="text-slate-400 hover:text-red-500" title="Delete Card">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4"><path fillRule="evenodd" d="M5 3.25A2.25 2.25 0 0 1 7.25 1h1.5A2.25 2.25 0 0 1 11 3.25v.5h-6v-.5Zm-1.5.5v.5A2.25 2.25 0 0 0 5.75 6h4.5A2.25 2.25 0 0 0 12.5 4.25v-.5h-9Z" clipRule="evenodd" /><path fillRule="evenodd" d="M4.5 6.5A.75.75 0 0 0 3.75 7.25v6.5c0 .414.336.75.75.75h7.5a.75.75 0 0 0 .75-.75v-6.5a.75.75 0 0 0-.75-.75h-7.5Z" clipRule="evenodd" /></svg>
                    </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <textarea
                    value={card.question}
                    onChange={e => handleCardChange(card.id, 'question', e.target.value)}
                    placeholder="Question"
                    rows={4}
                    className="w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md py-2 px-3 text-sm text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-jam-blue dark:focus:ring-pink-500"
                  />
                  <textarea
                    value={card.answer}
                    onChange={e => handleCardChange(card.id, 'answer', e.target.value)}
                    placeholder="Answer"
                    rows={4}
                    className="w-full bg-white dark:bg-slate-900 border border-jam-border dark:border-slate-600 rounded-md py-2 px-3 text-sm text-jam-dark dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-jam-blue dark:focus:ring-pink-500"
                  />
                </div>
              </div>
            ))}
          </div>
          <button onClick={handleAddCard} className="mt-3 w-full px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 border border-dashed border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600">
            + Add Card
          </button>
        </div>

        <div className="flex justify-end space-x-3 pt-4 border-t border-jam-border dark:border-slate-700">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600">
            Cancel
          </button>
          <button type="button" onClick={handleSaveChanges} className="px-4 py-2 text-sm font-medium text-white bg-jam-dark rounded-lg hover:bg-black dark:bg-pink-600 dark:hover:bg-pink-700">
            Save Changes
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default EditDeckModal;
