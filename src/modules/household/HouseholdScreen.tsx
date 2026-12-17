import { useState, type FormEvent } from 'react';
import { dayCenterUseCases } from '../../core/db/dayCenter';
import { eventBus } from '../../core/events/eventBus';
import type { HouseholdArea, MealType } from '../../core/db/types';
import { auraUseCases } from '../../core/db/useCases';
import { useResource } from '../../shared/utils/useResource';
import { EmptyState, ErrorState, GlassCard, GoldButton, ProgressRing } from '../../shared/ui';
import { ScreenHeading } from '../../shared/ui/ScreenHeading';

const loadTasks = () => auraUseCases.listHouseholdTasks();
const areas: Array<{ id: HouseholdArea; label: string }> = [
  { id: 'cleaning', label: 'Уборка' },
  { id: 'kitchen', label: 'Кухня' },
  { id: 'laundry', label: 'Стирка' },
  { id: 'maintenance', label: 'Дом и ремонт' },
  { id: 'other', label: 'Другое' }
];
const areaLabel = (area: HouseholdArea) => areas.find(item => item.id === area)?.label ?? 'Другое';

export function HouseholdScreen({ revision }: { revision: number }) {
  const resource = useResource(loadTasks, revision);
  const [title, setTitle] = useState('');
  const [area, setArea] = useState<HouseholdArea>('cleaning');
  const [notice, setNotice] = useState('');
  const tasks = resource.data ?? [];
  const openTasks = tasks.filter(task => !task.done);
  const completedTasks = tasks.filter(task => task.done);

  const addTask = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    try {
      await auraUseCases.addHouseholdTask(title, area);
      setTitle('');
      setNotice('Домашнее дело добавлено.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Не удалось добавить дело.');
    }
  };

  const toggleTask = async (id: string) => {
    try {
      await auraUseCases.toggleHouseholdTask(id);
      setNotice('Список обновлён.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Не удалось обновить дело.');
    }
  };

  const deleteTask = async (id: string) => {
    try {
      await auraUseCases.deleteHouseholdTask(id);
      setNotice('Дело удалено.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Не удалось удалить дело.');
    }
  };

  return <>
    <ScreenHeading eyebrow="AURA / БЫТ" title="Быт" description="Домашние дела — в одном спокойном, понятном списке." />
    {resource.error ? <ErrorState message={resource.error} onRetry={resource.retry} /> : resource.loading && !resource.data ? <div className="loading-state" role="status" aria-live="polite">Загружаем домашний список…</div> : <>
      <div className="section-grid">
        <GlassCard className="panel-padding">
          <div className="day-center-card-head"><div><span className="eyebrow">НА СЕГОДНЯ</span><h2 className="section-title">Порядок по шагам</h2></div><ProgressRing value={completedTasks.length} max={tasks.length || 1} label={`${completedTasks.length} из ${tasks.length} дел выполнено`} /></div>
          <p className="field-hint">Выполнено {completedTasks.length} из {tasks.length}. Список хранится локально в этом браузере.</p>
        </GlassCard>
        <GlassCard className="panel-padding">
          <h2 className="section-title">Добавить дело</h2>
          <form className="form-stack" onSubmit={addTask}>
            <label className="field-label">Что нужно сделать?
              <input className="field" value={title} onChange={event => setTitle(event.target.value)} placeholder="Например, разобрать кухню" maxLength={120} required />
            </label>
            <label className="field-label">Раздел
              <select className="field" value={area} onChange={event => setArea(event.target.value as HouseholdArea)}>{areas.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
            </label>
            <GoldButton type="submit" disabled={!title.trim()}>Добавить в список</GoldButton>
          </form>
        </GlassCard>
      </div>
      {notice && <p className="notice" role="status" aria-live="polite">{notice}</p>}
      <div className="section-grid day-center-grid--lower">
        <GlassCard className="panel-padding">
          <div className="day-center-card-head"><h2 className="section-title">Нужно сделать</h2><span>{openTasks.length}</span></div>
          {openTasks.length === 0 ? <EmptyState icon="household" title="Пока всё спокойно" description="Добавьте первое домашнее дело — оно появится здесь." /> : <ul className="row-list">{openTasks.map(task => <li className="data-row" key={task.id}>
            <label className="day-center-task"><input type="checkbox" checked={task.done} onChange={() => void toggleTask(task.id)} /><span><strong>{task.title}</strong><small>{areaLabel(task.area)}</small></span></label>
            <GoldButton variant="danger" onClick={() => void deleteTask(task.id)} aria-label={`Удалить: ${task.title}`}>Удалить</GoldButton>
          </li>)}</ul>}
        </GlassCard>
        <GlassCard className="panel-padding">
          <div className="day-center-card-head"><h2 className="section-title">Готово</h2><span>{completedTasks.length}</span></div>
          {completedTasks.length === 0 ? <p className="field-hint">Отмеченные дела появятся здесь.</p> : <ul className="row-list">{completedTasks.map(task => <li className="data-row is-checked" key={task.id}>
            <label className="day-center-task"><input type="checkbox" checked={task.done} onChange={() => void toggleTask(task.id)} /><span><strong>{task.title}</strong><small>{areaLabel(task.area)}</small></span></label>
            <GoldButton variant="danger" onClick={() => void deleteTask(task.id)} aria-label={`Удалить: ${task.title}`}>Удалить</GoldButton>
          </li>)}</ul>}
        </GlassCard>
      </div>
    </>}
    <HouseholdSupplies revision={revision} />
  </>;
}

const loadSupplies = () => dayCenterUseCases.snapshot();
const mealLabels: Record<MealType, string> = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
const mealOrder: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const timeFormat = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });

function HouseholdSupplies({ revision }: { revision: number }) {
  const resource = useResource(loadSupplies, revision);
  const [name, setName] = useState(''); const [quantity, setQuantity] = useState('1'); const [unit, setUnit] = useState('шт');
  const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  const go = (screen: string) => {
    const path = `/${screen}`;
    if (window.location.pathname !== path) window.history.pushState({ screen }, '', path);
    eventBus.emit('NAVIGATION_REQUESTED', { screen });
  };

  const addStock = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(quantity.replace(',', '.'));
    if (!name.trim()) { setNotice('Введите название продукта.'); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setNotice('Количество должно быть больше нуля.'); return; }
    setBusy(true); setNotice('');
    try {
      await dayCenterUseCases.addPantryStock(name.trim(), amount, unit.trim() || 'шт');
      setName(''); setQuantity('1'); setNotice('Запас обновлён.');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Не удалось сохранить запас.'); }
    finally { setBusy(false); }
  };

  if (resource.error) return <ErrorState message={resource.error} onRetry={resource.retry} />;
  const data = resource.data;
  const meals = data ? [...data.meals].sort((a, b) => mealOrder.indexOf(a.mealType) - mealOrder.indexOf(b.mealType)) : [];

  return <>
    <div className="section-grid household-grid">
      <GlassCard className="panel-padding">
        <h2 className="section-title">Питание сегодня<span>{meals.filter(meal => meal.completedAt).length}/{meals.length}</span></h2>
        {resource.loading && !data ? <div className="loading-state">Загрузка…</div> : !meals.length
          ? <EmptyState title="Меню не составлено" description="Здесь появятся блюда, запланированные на сегодня. В новом Календаре планировщика питания пока нет." icon="household" />
          : <ul className="row-list">{meals.map(meal => <li className="data-row" key={meal.id}><div><strong>{meal.title}</strong><small>{mealLabels[meal.mealType]} · порций: {meal.servings}</small></div><span className="data-row__trailing">{meal.completedAt ? 'Готово' : 'В плане'}</span></li>)}</ul>}
      </GlassCard>

      <GlassCard className="panel-padding">
        <h2 className="section-title">Кладовая<span>{data?.pantry.length ?? 0}</span></h2>
        <form className="inline-form household-form" onSubmit={addStock} aria-label="Добавить продукт в кладовую">
          <input className="field" value={name} onChange={event => setName(event.target.value)} maxLength={60} placeholder="Продукт" aria-label="Продукт" />
          <input className="field" value={quantity} onChange={event => setQuantity(event.target.value)} inputMode="decimal" aria-label="Количество" />
          <input className="field" value={unit} onChange={event => setUnit(event.target.value)} maxLength={12} aria-label="Единица" />
          <GoldButton type="submit" disabled={busy}>Добавить</GoldButton>
        </form>
        {notice && <p className="field-hint" role="status">{notice}</p>}
        {!data?.pantry.length ? <p className="field-hint">Запасов пока нет. Добавленные продукты учитываются при планировании еды.</p>
          : <ul className="row-list">{data.pantry.map(item => <li className="data-row" key={item.id}><div><strong>{item.name}</strong></div><span className="data-row__trailing">{item.quantity} {item.unit}</span></li>)}</ul>}
      </GlassCard>

      <GlassCard className="panel-padding">
        <h2 className="section-title">Напоминания<span>{data?.reminders.length ?? 0}</span></h2>
        {!data?.reminders.length ? <p className="field-hint">На сегодня напоминаний нет.</p>
          : <ul className="row-list">{data.reminders.slice(0, 8).map(item => <li className="data-row" key={item.id}><div><strong>{item.title}</strong></div><span className="data-row__trailing">{timeFormat.format(new Date(item.dueAt))}</span></li>)}</ul>}
        <div className="form-actions" style={{ marginTop: 14 }}>
          <GoldButton variant="secondary" onClick={() => go('shopping')}>Список покупок</GoldButton>
          <GoldButton variant="quiet" onClick={() => go('day-center')}>Календарь</GoldButton>
        </div>
      </GlassCard>
    </div></>;
}
