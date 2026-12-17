import React, { useState } from 'react';
import { CategoryItem } from '../types';
import {
  Tag,
  Plus,
  Edit3,
  Trash2,
  Search,
  Check,
  Settings,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

interface CategoriesViewProps {
  categories: CategoryItem[];
  onAddCategory: (category: Omit<CategoryItem, 'id'>) => void;
  onEditCategory: (category: CategoryItem) => void;
  onDeleteCategory: (id: string) => void;
  onResetCategories?: () => void;
}

const COLOR_PRESETS = [
  '#EF4444', // Red
  '#F59E0B', // Amber
  '#10B981', // Emerald
  '#06B6D4', // Cyan
  '#3B82F6', // Blue
  '#6366F1', // Indigo
  '#8B5CF6', // Purple
  '#EC4899', // Pink
  '#64748B', // Slate
  '#820AD1', // Violet
  '#EC7000', // Orange
];

// ISOLATED MODAL: Add Category Modal
interface AddCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (category: Omit<CategoryItem, 'id'>) => void;
}

const AddCategoryModal: React.FC<AddCategoryModalProps> = ({ isOpen, onClose, onAdd }) => {
  const { t } = useLanguage();
  const [name, setName] = useState('');
  const [type, setType] = useState<'Despesa' | 'Receita' | 'Ambos'>('Despesa');
  const [color, setColor] = useState('#3B82F6');
  const [description, setDescription] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAdd({
      name: name.trim(),
      type,
      color,
      description: description.trim(),
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Plus className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <span>{t('Cadastrar Nova Categoria')}</span>
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Nome da Categoria')}
            </label>
            <input
              type="text"
              placeholder="Ex: Assinaturas & Streaming"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Tipo de Categoria')}
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as any)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 font-semibold"
            >
              <option value="Despesa">{t('Despesa (-)')}</option>
              <option value="Receita">{t('Receita (+)')}</option>
              <option value="Ambos">{t('Ambos (Receita e Despesa)')}</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              {t('Cor da Categoria')}
            </label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform ${
                    color === c ? 'scale-110 border-indigo-600 shadow-md ring-2 ring-indigo-400/50' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Descrição (Opcional)')}
            </label>
            <textarea
              rows={2}
              placeholder="Instruções ou detalhes sobre o que se enquadra nesta categoria..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-medium text-xs text-slate-700 dark:text-slate-300 transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold text-xs shadow-md shadow-indigo-900/30 hover:bg-indigo-700 transition-colors"
            >
              {t('Salvar Categoria')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ISOLATED MODAL: Edit Category Modal
interface EditCategoryModalProps {
  category: CategoryItem | null;
  onClose: () => void;
  onSave: (category: CategoryItem) => void;
}

const EditCategoryModal: React.FC<EditCategoryModalProps> = ({ category, onClose, onSave }) => {
  const { t } = useLanguage();
  if (!category) return null;

  const [name, setName] = useState(category.name);
  const [type, setType] = useState<'Despesa' | 'Receita' | 'Ambos'>(category.type);
  const [color, setColor] = useState(category.color);
  const [description, setDescription] = useState(category.description || '');

  React.useEffect(() => {
    if (category) {
      setName(category.name);
      setType(category.type);
      setColor(category.color);
      setDescription(category.description || '');
    }
  }, [category]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    onSave({
      ...category,
      name: name.trim(),
      type,
      color,
      description: description.trim(),
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Edit3 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <span>{t('Editar Categoria')}</span>
        </h3>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Nome da Categoria')}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
              required
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Tipo de Categoria')}
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as any)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 font-semibold"
            >
              <option value="Despesa">{t('Despesa (-)')}</option>
              <option value="Receita">{t('Receita (+)')}</option>
              <option value="Ambos">{t('Ambos (Receita e Despesa)')}</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1">
              {t('Cor da Categoria')}
            </label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-transform ${
                    color === c ? 'scale-110 border-indigo-600 shadow-md ring-2 ring-indigo-400/50' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {t('Descrição (Opcional)')}
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl mt-1 bg-slate-50 dark:bg-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-medium text-xs text-slate-700 dark:text-slate-300 transition-colors"
            >
              {t('Cancelar')}
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold text-xs shadow-md shadow-indigo-900/30 hover:bg-indigo-700 transition-colors"
            >
              {t('Salvar Alterações')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
  onResetCategories,
}) => {
  const { t } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Todos' | 'Despesa' | 'Receita' | 'Ambos'>('Todos');

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryItem | null>(null);
  const [catToDelete, setCatToDelete] = useState<CategoryItem | null>(null);
  const [showResetModal, setShowResetModal] = useState(false);

  const filteredCategories = categories.filter((cat) => {
    const matchesSearch =
      cat.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (cat.description && cat.description.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesType = typeFilter === 'Todos' || cat.type === typeFilter || cat.type === 'Ambos';
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 flex items-center gap-1 border border-indigo-200 dark:border-indigo-800">
              <Settings className="w-3.5 h-3.5" />
              {t('Painel do Administrador')}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2 mt-2">
            <Tag className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            <span>{t('Gerenciamento de Categorias')}</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Cadastre, edite e remova as categorias utilizadas no controle financeiro.')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onResetCategories && (
            <button
              onClick={() => setShowResetModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold rounded-xl text-xs border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
              title={t('Restaurar Categorias Padrão')}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span>{t('Restaurar Categorias')}</span>
            </button>
          )}

          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm transition-all shadow-md shadow-indigo-900/20"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Nova Categoria')}</span>
          </button>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder={t('Buscar categoria por nome...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-indigo-500 text-slate-800 dark:text-slate-200"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">{t('Filtrar:')}</span>
          {(['Todos', 'Despesa', 'Receita', 'Ambos'] as const).map((filterT) => (
            <button
              key={filterT}
              onClick={() => setTypeFilter(filterT)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                typeFilter === filterT
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {t(filterT)}
            </button>
          ))}
        </div>
      </div>

      {/* Categories Table (Wrapped in 10-line max scroll container) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <span>{t('Listagem de Categorias')}</span>
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
              ({filteredCategories.length} {t('registradas')})
            </span>
          </h2>
          <span className="text-xs text-slate-400 font-medium">{t('Tabela com scroll (máx. 10 linhas visíveis)')}</span>
        </div>

        <div className="max-h-[460px] overflow-y-auto relative border-t border-slate-100 dark:border-slate-800">
          {filteredCategories.length === 0 ? (
            <div className="text-center py-12 text-slate-400 text-sm">
              {t('Nenhuma categoria encontrada com os filtros aplicados.')}
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-sm">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/90 backdrop-blur-md z-10 border-b border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">{t('Cor')}</th>
                  <th className="py-3 px-4">{t('Nome da Categoria')}</th>
                  <th className="py-3 px-4">{t('Tipo')}</th>
                  <th className="py-3 px-4">{t('Descrição')}</th>
                  <th className="py-3 px-4 text-center">{t('Ações (CRUD)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredCategories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-4">
                      <div
                        className="w-6 h-6 rounded-full shadow-2xs border border-white dark:border-slate-700"
                        style={{ backgroundColor: cat.color }}
                      />
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100">
                      {t(cat.name)}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          cat.type === 'Receita'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : cat.type === 'Despesa'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                        }`}
                      >
                        {t(cat.type)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 dark:text-slate-400 text-xs max-w-xs truncate">
                      {cat.description || '-'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setEditingCategory(cat)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                          title={t('Editar Categoria')}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setCatToDelete(cat)}
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                          title={t('Excluir Categoria')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ISOLATED MODALS */}
      <AddCategoryModal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        onAdd={onAddCategory}
      />

      <EditCategoryModal
        key={editingCategory?.id || 'edit-cat-modal'}
        category={editingCategory}
        onClose={() => setEditingCategory(null)}
        onSave={onEditCategory}
      />

      {/* Confirmation Modal - Delete Category */}
      {catToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('Excluir Categoria')}</h3>
                <p className="text-xs text-slate-500">{t('Confirmar exclusão de categoria do sistema')}</p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-xl space-y-1.5 border border-slate-200/60 dark:border-slate-700/50">
              <div className="flex items-center gap-2">
                <div
                  className="w-4 h-4 rounded-full"
                  style={{ backgroundColor: catToDelete.color }}
                />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {t(catToDelete.name)}
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Tipo')}: {t(catToDelete.type)} | {catToDelete.description || '-'}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCatToDelete(null)}
                className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold transition-colors"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteCategory(catToDelete.id);
                  setCatToDelete(null);
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md shadow-rose-900/30 transition-colors"
              >
                {t('Excluir Definitivamente')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Confirm Restore Categories */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-md w-full shadow-2xl text-slate-900 dark:text-slate-100 space-y-4">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="p-3 bg-rose-100 dark:bg-rose-950/50 rounded-2xl">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black">{t('Restaurar Categorias Padrão')}</h3>
                <p className="text-xs text-rose-500 font-semibold">{t('Operação irreversível')}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('Esta ação restaurará as categorias originais do sistema.')}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                {t('Cancelar')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onResetCategories) {
                    onResetCategories();
                  }
                  setShowResetModal(false);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-black shadow-md shadow-rose-900/30 transition-colors cursor-pointer"
              >
                {t('Confirmar Limpeza')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
