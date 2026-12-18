// Explicit built-in messages only. Never intercept native dialogs or translate workbook fields or parser details.
(() => {
  const strings = {
    jsonRead: ['Не удалось прочитать файл JSON. Проверьте формат файла.', 'JSON файлын оқу мүмкін болмады. Файл пішімін тексеріңіз.', 'Could not read the JSON file. Check the file format.'],
    detail: ['Технические сведения: ', 'Техникалық мәлімет: ', 'Technical details: '],
    number: ['Введите ответ числом.', 'Жауапты санмен енгізіңіз.', 'Enter a numeric answer.'],
    noPoints: ['На плоскости пока нет точек.', 'Жазықтықта әзірге нүктелер жоқ.', 'There are no points on the plane yet.'],
    noMeasurements: ['Таблица измерений пуста.', 'Өлшеу кестесі бос.', 'The measurement table is empty.'],
    cardFront: ['Заполните лицевую сторону карточки.', 'Карточканың алдыңғы бетіне мәтін енгізіңіз.', 'Enter the text for the front of the card.'],
    category: ['Выберите хотя бы одну категорию вопросов.', 'Кемінде бір сұрақ санатын таңдаңыз.', 'Select at least one question category.'],
    savedCase: ['Сценарий сохранён в локальном архиве.', 'Сценарий жергілікті мұрағатта сақталды.', 'Scenario saved in the local archive.'],
    sprint: ['Спринт завершён. Правильных ответов: {0}.', 'Спринт аяқталды. Дұрыс жауаптар саны: {0}.', 'Sprint complete. Correct answers: {0}.'],
    copy: ['Не удалось скопировать автоматически. Выделите и скопируйте текст вручную.', 'Мәтінді автоматты түрде көшіру мүмкін болмады. Мәтінді белгілеп, өзіңіз көшіріңіз.', 'Automatic copying failed. Select and copy the text manually.'],
    prices: ['Цены обновлены.', 'Бағалар жаңартылды.', 'Prices updated.'],
    noIdeas: ['На доске пока нет заметок. Добавьте первую идею.', 'Тақтада әзірге жазба жоқ. Алғашқы идеяны қосыңыз.', 'There are no notes on the board yet. Add your first idea.'],
    sectors: ['Максимальное число секторов: 12.', 'Секторлардың ең көп саны: 12.', 'Maximum number of sectors: 12.'],
    economyHelp: ['Экономический симулятор для школьников\n\n• Управляйте финансами\n• Находите работу\n• Изучайте курсы\n• Покупайте нужные вещи\n• Открывайте депозиты\n• Следите за балансом', 'Оқушыларға арналған экономикалық симулятор\n\n• Қаржыны басқарыңыз\n• Жұмыс табыңыз\n• Курстардан өтіңіз\n• Қажетті заттарды сатып алыңыз\n• Депозит ашыңыз\n• Шоттағы қалдықты бақылаңыз', 'Economics simulator for students\n\n• Manage money\n• Find a job\n• Take courses\n• Buy items\n• Open deposits\n• Track your balance'],
    deposit: ['Сумма депозита (срок: {0} мес., ставка: {1}%, минимум: 1 000 ₸):', 'Депозит сомасы (мерзімі: {0} ай, мөлшерлеме: {1}%, ең азы: 1 000 ₸):', 'Deposit amount (term: {0} months, rate: {1}%, minimum: 1 000 ₸):'],
    depositMin: ['Минимальная сумма депозита: 1 000 ₸.', 'Депозиттің ең аз сомасы: 1 000 ₸.', 'Minimum deposit: 1 000 ₸.'],
    credit: ['Срок кредита {0} ₸ по ставке {1}% (от 6 до 36 месяцев):', '{1}% мөлшерлемемен {0} ₸ несие мерзімі (6–36 ай):', 'Term for a loan of {0} ₸ at {1}% (6–36 months):'],
    creditTerm: ['Срок кредита: от 6 до 36 месяцев.', 'Несие мерзімі: 6 айдан 36 айға дейін.', 'Loan term: 6 to 36 months.']
  };
  window.ULToolMessage = (key, lang = document.documentElement.lang, ...values) =>
    strings[key][lang === 'kk' || lang === 'kz' ? 1 : lang === 'en' ? 2 : 0].replace(/\{(\d+)\}/g, (_, i) => String(values[i]));
})();
