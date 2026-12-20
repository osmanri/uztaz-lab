// Explicit built-in messages only. Never intercept native dialogs or translate workbook fields or parser details.
(() => {
  const strings = {
    caseNotSaved: ["Сценарий не сохранён. Он остаётся в редакторе: повторите сохранение или экспортируйте JSON.", "Сценарий сақталмады. Ол редакторда ашық: қайта сақтаңыз немесе JSON файлына экспорттаңыз.", "Scenario not saved. It is still in the editor: retry saving or export JSON."],
    cloudShape: ["Неверный формат проекта облака слов. Проверьте текст и параметры или выберите JSON, сохранённый этим инструментом.", "Сөздер бұлты жобасының пішімі дұрыс емес. Мәтін мен параметрлерді тексеріңіз немесе осы құралда сақталған JSON файлын таңдаңыз.", "Invalid word-cloud project format. Check the text and settings, or choose JSON saved by this tool."],
    cloudImported: ["Проект облака слов загружен.", "Сөздер бұлтының жобасы жүктелді.", "Word-cloud project loaded."],
    objectNeeded: ["Ожидается объект JSON с данными проекта.", "Жоба деректері бар JSON нысаны қажет.", "Expected a JSON object containing the project data."],
    wordsNeeded: ["В файле нет непустого списка слов (words).", "Файлда бос емес сөздер тізімі (words) жоқ.", "Expected a non-empty word list (words)."],
    cluesNeeded: ["Не найдены слова с вопросами.", "Сұрақтары бар сөздер табылмады.", "No words with clues were found."],
    wordsImported: ["Загружено слов: {0}.", "Жүктелген сөздер саны: {0}.", "Words loaded: {0}."],
    wordMinimum: ["Чтобы построить кроссворд, добавьте не менее двух слов.", "Сөзжұмбақ құрастыру үшін кемінде екі сөз қосыңыз.", "Add at least two words to build the crossword."],
    setsNeeded: ["В файле нет корректного списка наборов (customSets).", "Файлда жарамды жинақтар тізімі (customSets) жоқ.", "Expected a valid set list (customSets)."],
    setsImported: ["Импортировано наборов: {0}.", "Импортталған жинақтар саны: {0}.", "Sets imported: {0}."],
    problemsNeeded: ["Файл должен содержать непустой список заданий (problems).", "Файлда бос емес тапсырмалар тізімі (problems) болуы керек.", "Expected a non-empty problem list (problems)."],
    problemsInvalid: ["Не удалось прочитать задания. Проверьте текст и ответ в каждом задании.", "Тапсырмаларды оқу мүмкін болмады. Әр тапсырманың мәтіні мен жауабын тексеріңіз.", "Could not read the problems. Check the text and answer for each one."],
    problemsImported: ["Набор заданий загружен.", "Тапсырмалар жинағы жүктелді.", "Problem set loaded."],
    moleculeShape: ["В файле нет списков атомов и связей (atoms, bonds).", "Файлда атомдар мен байланыстар тізімдері (atoms, bonds) жоқ.", "Expected atom and bond lists (atoms, bonds)."],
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
