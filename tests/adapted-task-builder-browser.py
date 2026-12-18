"""A11/T41: compare a synthetic class task, review, save locally, and print the pupil view."""
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from runpy import run_path
from playwright.sync_api import expect

run = run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']


def adapted_task(page, lang, offline):
    p=page.locator
    kk=lang=='kk'
    site_lang='kz' if kk else 'ru'
    click=lambda id:p('#'+id).press('Enter')
    source=p('#inputOriginalTask')
    objective=p('#inputObjective')
    adapted=p('#wsAdaptedText')
    confirmation=p('#teacherReviewConfirm')
    save=p('#btnSaveTask')
    print_btn=p('#btnPrintWorksheet')
    database='ustazlab_adapted_tasks'
    old=[{'subject':'Legacy synthetic task','original':'LEGACY_TEMPLATE_ONLY'}]
    # Seed an old-format synthetic template already in the currently authorized temporary scope; raw unknown-owner originals are tested separately.
    page.evaluate('(args)=>window.ULPrivate.local.setItem(args[0],JSON.stringify(args[1]))',[database,old])
    initial=lambda:page.evaluate('(key)=>JSON.parse(window.ULPrivate.local.getItem(key))',database)
    assert initial()==old
    expect(p('#ulBrand img')).to_have_attribute('src','/images/logo.svg?v=7')
    expect(p('#adaptedMain')).to_have_attribute('lang',lang)
    expect(p('.lang-switch-app')).to_have_count(0)
    expect(p('#adaptedPrivacyNote')).to_contain_text('диагноз')
    start=source.input_value()
    expect(adapted).to_have_value(re.compile(r'50.*18.*6',re.S))
    expect(save).to_be_disabled(); expect(print_btn).to_be_disabled()
    # Keyboard / original native click: direct browser print cannot expose an unchecked draft.
    page.emulate_media(media='print')
    expect(p('#worksheetBox')).to_be_hidden(); expect(p('#adaptedPrintBlocked')).to_be_visible()
    page.emulate_media(media='screen')

    condition=('Сөреде 46 дәптер болды. 14 дәптер таратылды. Тағы 9 дәптер әкелінді. '
               'Неше дәптер қалды? Екі амалды да жазып, жауабыңды тексер.' if kk else
               'На полке было 46 тетрадей. Раздали 14 тетрадей. Принесли ещё 9 тетрадей. '
               'Сколько тетрадей стало? Запиши оба действия и проверь ответ.')
    lesson='Екі амалмен есеп шығару' if kk else 'Решать задачи в два действия'
    internal='SYNTHETIC_TEACHER_ONLY_714'
    old_adapted=adapted.input_value()
    objective.fill(' '); click('btnGenerateAdapted')
    expect(objective).to_be_focused(); expect(objective).to_have_attribute('aria-invalid','true')
    expect(p('#draftFormStatus')).not_to_be_empty(); expect(adapted).to_have_value(old_adapted)
    objective.fill(lesson); source.fill('')
    click('btnGenerateAdapted'); expect(source).to_be_focused()
    expect(source).to_have_attribute('aria-invalid','true')
    expect(confirmation).to_be_disabled()
    click('btnUndoAdaptation'); expect(source).to_have_value(start); expect(confirmation).to_be_focused()
    objective.fill(lesson); source.fill(condition)
    p('#inputTeacherNotes').fill(internal)
    p('#selectStepCount').select_option('4')
    click('btnGenerateAdapted')
    expect(p('#draftFormStatus')).to_be_empty()
    assert ' '.join(adapted.input_value().split())==condition
    expect(p('.step-title-input')).to_have_count(4)
    expect(p('#wsObjectiveText')).to_have_text(lesson)
    changed=('Сөреде 46 дәптер бар еді. 14 дәптерді таратты.\nТағы 9 дәптер әкелді. Енді неше дәптер бар?\nЕкі амалды жазып, жауабыңды тексер.' if kk else
             'Было 46 тетрадей. Раздали 14.\nПринесли ещё 9 тетрадей. Сколько тетрадей стало?\nЗапиши оба действия и проверь ответ.')
    adapted.fill(changed)
    long_step=('Алдымен қалдықты анықта, содан кейін әкелінген дәптерлерді қос. ' if kk else
               'Сначала найди остаток, затем учти тетради, которые принесли. ')+('Салыстыр: ' if kk else 'Сравни: ')+' <46−14>  END_STEP_714'
    p('.step-title-input').first.fill(long_step)
    p('#wsCueContent').fill(('Сандарды белгіле: ' if kk else 'Отметь числовые данные: ')+'46; 14; 9')
    click('btnAddStepBtn')
    expect(p('.step-title-input')).to_have_count(5)
    expect(p('.step-title-input').last).to_be_focused()
    p('.step-delete-btn').last.press('Enter')
    expect(p('.step-title-input')).to_have_count(4)
    expect(p('.step-title-input').last).to_be_focused()
    click('tabViewCompare')
    expect(p('#compareOriginalText')).to_have_text(condition)
    expect(p('#compareAdaptedSummary')).to_contain_text('END_STEP_714')
    expect(p('#compareAdaptedSummary li').first).to_have_text(long_step)
    assert p('#compareAdaptedSummary li').first.evaluate('e=>e.children.length') == 0
    expect(p('#compareAdaptedSummary')).to_contain_text('46; 14; 9')
    expect(p('#compareAdaptedSummary')).not_to_contain_text(internal)

    # Changing locale must not regenerate the preset or discard any teacher edits.
    p('.lang-btn[data-lang="'+('ru' if kk else 'kz')+'"]').press('Enter')
    expect(p('#compareOriginalText')).to_have_text(condition)
    expect(p('#compareAdaptedSummary')).to_contain_text('END_STEP_714')
    p('.lang-btn[data-lang="'+site_lang+'"]').press('Enter')
    expect(p('#adaptedMain')).to_have_attribute('lang',lang)
    expect(source).to_have_value(condition)

    # Real shared cancellation dialog, including focus return. Repeating Generate also prompts.
    for trigger in ('btnPresetScience','btnGenerateAdapted'):
        click(trigger)
        dialog=p('dialog[open]')
        expect(dialog.locator('button[data-v="0"]')).to_be_focused()
        page.keyboard.press('Escape')
        expect(dialog).to_have_count(0)
        expect(p('#'+trigger)).to_be_focused()
        expect(p('#compareAdaptedSummary')).to_contain_text('END_STEP_714')
    assert initial()==old

    # Pending form change revokes even an affirmative review; undo is deterministic.
    confirmation.check(); expect(print_btn).to_be_enabled(); expect(save).to_be_enabled()
    source.fill(condition+' Тест.')
    expect(confirmation).to_be_disabled(); expect(save).to_be_disabled()
    source.fill(condition)
    expect(confirmation).not_to_be_checked();expect(save).to_be_disabled()
    confirmation.check()
    click('btnSaveTask')
    records=initial()
    assert records[0]==old[0] and len(records)==2
    assert records[1]['original']==condition and records[1]['adapted']==changed
    assert records[1]['steps'][0]['title']==long_step
    expect(p('#draftSaveStatus')).to_contain_text('браузер')

    # Print preview has only the student-facing condition/objective/steps. Compare remains open on screen.
    page.emulate_media(media='print')
    expect(p('#worksheetBox')).to_be_visible(); expect(p('#compareGrid')).to_be_hidden()
    expect(p('#wsAdaptedText')).to_be_hidden(); expect(p('#wsPrintAdaptedText')).to_have_text(changed)
    expect(p('#wsTeacherNotesBox')).to_be_hidden()
    expect(p('#teacherReviewConfirm')).to_be_hidden()
    out=os.environ.get('T41_OUTPUT_DIR')
    if out:
        base=Path(out); base.mkdir(parents=True,exist_ok=True)
        dest=base/f'{lang}-{page.viewport_size["width"]}-{int(offline)}.pdf'
        page.pdf(path=str(dest),prefer_css_page_size=True,print_background=True)
        if shutil.which('pdftotext'):
            text=subprocess.check_output(['pdftotext',str(dest),'-'],text=True)
            assert 'END_STEP_714' in text and '46' in text and '14' in text and '9' in text,text
            assert internal not in text and 'LEGACY_TEMPLATE_ONLY' not in text,text
    page.emulate_media(media='screen')
    expect(p('#compareGrid')).to_be_visible()
    expect(p('#tabViewCompare')).to_have_attribute('aria-pressed','true')
    if out:
        p('#compareGrid').scroll_into_view_if_needed()
        page.screenshot(path=str(base/f'{lang}-{page.viewport_size["width"]}-{int(offline)}-compare.png'))
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
    if page.viewport_size['width']<=390:
        r=p('#compareGrid .compare-col').evaluate_all('n=>n.map(x=>x.getBoundingClientRect().top)')
        assert r[1]>r[0],r

    # Alternate response must not silently lack options or duplicate them.
    p('#selectResponseFormat').select_option('options')
    click('btnGenerateAdapted')
    expect(p('#inputOptionA')).to_have_attribute('aria-invalid','true')
    for key,value in zip('ABC',['41','41','51']):
        p('#inputOption'+key).fill(value)
    click('btnGenerateAdapted');expect(p('#inputOptionA')).to_have_attribute('aria-invalid','true')
    p('#inputOptionB').fill('49')
    click('btnGenerateAdapted')
    p('dialog[open] button[data-v="1"]').press('Enter')
    expect(p('#compareAdaptedSummary')).to_contain_text('B. 49')
    expect(p('#compareAdaptedSummary')).not_to_contain_text('END_STEP_714')
    expect(save).to_be_disabled(); expect(confirmation).not_to_be_checked()
    click('tabViewWorksheet')
    expect(p('#wsResponseOptions')).to_be_visible(); expect(p('#wsAnswerArea')).to_be_hidden()
    adapted.fill(' ')
    expect(confirmation).to_be_disabled()
    click('btnUndoAdaptation')
    expect(confirmation).to_be_enabled()
    assert len(initial())==2
    return 'source/student facts + objective, local review and revocation, keyboard cancellation, PDF excludes teacher notes, prior save and repeat'


if __name__=='__main__':
    sys.exit(run([('T41','/app/adapted-task-builder.html',adapted_task)]))
