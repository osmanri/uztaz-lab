"""A11/T21–T22: actual PDF contents, scoring and isolated lotto rounds."""
from pathlib import Path
from runpy import run_path
from subprocess import run
import json
import re
import sys

from playwright.sync_api import expect

run_checks=run_path(str(Path(__file__).with_name('timeline-and-map-browser.py')))['run_checks']
EXAMPLES="localStorage.getItem('ustazlab_math_examples_v1')"


def examples(page,lang,offline):
    p=page.locator
    teacher=p('#tabTeacher')
    student=p('#tabStudent')
    output=p('#tabPrint')
    generate=p('#btnGenerateSet')
    problems=p('#teacherProblemsList .math-problem-card')
    score=p('#studentScoreText')
    answers=p('#studentProblemsList .student-answer-input')
    if offline:
        expect(problems).to_have_count(5)
        student.press('Enter')
        expect(score).to_contain_text('5')
        teacher.press('Enter')
    else:
        p('#countSelect').select_option('5')
    for id, value in [('minAInput','61'),('maxAInput','64'),('minBInput','39'),('maxBInput','43')]:
        p('#'+id).fill(value)
        p('#'+id).press('Tab')
    for op in ('Sub','Mul','Div'):
        p('#op'+op).uncheck()
    generate.press('Enter')
    expect(problems).to_have_count(5)
    expressions=[tuple(map(int,re.search(r'(\d+)\s*\+\s*(\d+)',card).groups())) for card in problems.locator('.problem-text').all_text_contents()]
    assert len(set(expressions))==5 and all(61<=a<=64 and 39<=b<=43 for a,b in expressions)
    sums=[a+b for a,b in expressions]
    student.press('Enter')
    for i,n in enumerate(sums):
        answers.nth(i).fill(str(n if i else n+200))
    p('#btnCheckStudentAnswers').press('Enter')
    expect(score).to_contain_text('80%')
    expect(p('#studentProblemsList .incorrect')).to_have_count(1)
    expect(p('#studentProblemsList .problem-result-text').first).to_have_text('Қате' if lang=='kk' else 'Неверно')
    answers.first.fill(str(sums[0]))
    expect(p('#studentScoreBadge')).to_be_hidden()
    p('#btnCheckStudentAnswers').press('Enter')
    expect(score).to_contain_text('100%')
    snapshot=page.evaluate(EXAMPLES)
    p('#maxAInput').fill('0'); p('#maxAInput').press('Tab')
    generate.press('Enter')
    expect(p('#generationStatus')).not_to_be_empty()
    assert page.evaluate(EXAMPLES)==snapshot
    p('#maxAInput').fill('64'); p('#maxAInput').press('Tab')
    with page.expect_event('dialog') as rejected:
        page.once('dialog',lambda d:d.dismiss())
        p('#inputImportJson').set_input_files({'name':'malformed.json','mimeType':'application/json','buffer':json.dumps({'problems':[{'textDisplay':'1 + 2 = ____'}]}).encode()})
    assert rejected.value.type=='alert' and page.evaluate(EXAMPLES)==snapshot
    teacher.press('Enter')
    p('#btnToggleAnswers').press('Enter')
    expect(p('#teacherProblemsList .problem-answer-badge')).to_have_count(5)
    output.press('Enter')
    expect(p('#printProblemsGrid .answer-space')).to_have_count(5)
    def pdf():
        data=page.pdf(prefer_css_page_size=True, print_background=True)
        rendered=run(['pdftotext','-layout','-','-'],input=data,check=True,capture_output=True).stdout.decode()
        return [section.strip() for section in rendered.split('\f') if section.strip()]
    for mode,want in [('separate',2),('none',1)]:
        p('#printAnswersSelect').select_option(mode)
        pages=pdf()
        assert len(pages)==want,(mode,pages)
        student_tokens=set(map(int,re.findall(r'\b\d+\b',pages[0])))
        assert student_tokens.isdisjoint(sums),pages
        if mode=='separate':
            assert set(sums)<=set(map(int,re.findall(r'\b\d+\b',pages[1]))),pages
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return '5 bounded unique tasks, wrong 80→100%, saved results, invalid range/import unchanged, actual A4 key 2 pages vs pupil-only 1'


def loto(page,lang,offline):
    p=page.locator
    board=p('#board button.cell')
    next_round=p('#btnNextRound')
    p('#rangeSelect').select_option('1')
    p('#operationSelect').select_option('add')
    def make_pair(a,b):
        page.evaluate("""args=>{
            let calls=0;const orig=Math.random;
            Math.random=()=>{if(calls===0){calls++;return (args[0]-.5)/9}
            if(calls===1){calls++;Math.random=orig;return (args[1]-.5)/9}
            return orig();}
        }""",[a,b])
        next_round.press('Enter')
        expect(p('#question')).to_have_text(f'{a} + {b} = ?')
        expect(board).to_have_count(16)
        assert len(set(board.all_text_contents()))==16
        expect(p('#board .cell.correct, #board .cell.wrong')).to_have_count(0)
        expect(p('#cellsRemaining')).to_contain_text('16')
    def click_cell(el):
        if page.evaluate('navigator.maxTouchPoints > 0'):
            el.tap()
        else:
            el.press('Space')
    for a,b in [(1,2),(2,1)]:
        make_pair(a,b)
        correct=p('#board button[data-answer="3"]')
        expect(correct).to_have_count(1)
        wrong=p('#board button:not([data-answer="3"])').first
        click_cell(wrong)
        expect(wrong).to_be_disabled()
        expect(p('#cellsRemaining')).to_contain_text('15')
        expect(p('#roundFeedback')).not_to_be_empty()
        click_cell(correct)
        expect(correct).to_have_class(re.compile(r'\bcorrect\b'))
        expect(p('#board button:disabled')).to_have_count(16)
        expect(next_round).to_be_focused()
        expect(p('#lastPair')).to_contain_text(f'{a} + {b} = 3')
        expect(p('#cellsRemaining')).to_contain_text('14')
    for op,symbol in [('sub','−'),('mul','×'),('div','÷')]:
        p('#operationSelect').select_option(op)
        match=re.fullmatch(r'(\d+)\s+'+symbol+r'\s+(\d+)\s+=\s+\?',p('#question').inner_text())
        assert match, p('#question').inner_text()
        a,b=map(int,match.groups())
        val=a-b if op=='sub' else a*b if op=='mul' else a//b
        if op=='div': assert b>0 and a%b==0
        expect(p(f'#board button[data-answer="{val}"]')).to_have_count(1)
        expect(p('#board button:not(:disabled)')).to_have_count(16)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    return '2 different equations same result, 16 unique cells, wrong/right, fresh second round, remaining/last pair plus all operations'


if __name__=='__main__':
    sys.exit(run_checks([('T21','/app/math-examples.html',examples),('T22','/app/math-loto.html',loto)]))
