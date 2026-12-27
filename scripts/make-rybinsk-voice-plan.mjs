import {rybinskWinterQuiz as quiz,rybinskWinterFinals as finals} from '../src/rybinsk-winter-questions.mjs';
import {voiceId,fullVoiceId} from '../src/question-pack.mjs';import fs from 'node:fs';
// Keep IDs computed from the exact game text/order; expand numbers only in the
// spoken phrase for Russian inflection. Prompt-only clips preserve shuffle.
const spoken=t=>t.replace(/19 декабря 2026 года/g,'девятнадцатого декабря две тысячи двадцать шестого года').replace(/в декабре 2026 года/g,'в декабре две тысячи двадцать шестого года').replace(/950 лет Рыбинска в 2021 году/g,'девятьсот пятьдесят лет Рыбинска в две тысячи двадцать первом году').replace(/на март 2027 года/g,'на март две тысячи двадцать седьмого года').replace(/масштаб 1 к 100/g,'масштаб один к ста').replace(/шириной 9 сантиметров/g,'шириной девять сантиметров').replace(/«12 стульев»/g,'«Двенадцать стульев»').replace(/\b9 метров/g,'девять метров').replace(/\b90 метров/g,'девяносто метров').replace(/\b90 сантиметров/g,'девяносто сантиметров').replace(/\b900 метров/g,'девятьсот метров');
const entries=[...quiz,...finals];
const lines=entries.map((q,i)=>({id:voiceId(q.text),text:spoken(q.text),canonicalText:q.text,kind:'question',group:i<quiz.length?'quiz':'final'}));
const fullLines=entries.map((q,i)=>({id:fullVoiceId(q.text,q.options),text:spoken(q.text+' Варианты: '+q.options.join('. ')+'.'),canonicalText:q.text,options:q.options,kind:'question-full',group:i<quiz.length?'quiz':'final'}));
fs.writeFileSync(new URL('../narration/rybinsk-winter-voice-plan.json',import.meta.url),JSON.stringify({version:1,lines,fullLines},null,2)+'\n');
