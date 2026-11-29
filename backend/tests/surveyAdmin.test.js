const { parseInput } = require('../src/services/surveyAdminService');
const { scoreForAnswer } = require('../src/services/surveyService');
const { calculateSubScores } = require('../src/services/scoringService');

const validChoice = {
  domain: 'screen_time',
  ageSegments: ['7-11', '12-15'],
  type: 'single-choice',
  prompt: "Combien d'heures passes-tu sur les écrans un jour d'école ?",
  options: [
    { label: "Moins d'une heure", score: 90 },
    { label: '1 à 3 heures', score: 60 },
    { label: 'Plus de 3 heures', score: 20 },
  ],
};

const fieldErrors = (body) => {
  try {
    parseInput(body);
    return {};
  } catch (error) {
    return error.details || {};
  }
};

describe('parseInput (question créée par l’administrateur)', () => {
  it('accepte une question à choix unique et dérive la valeur des réponses', () => {
    const data = parseInput(validChoice);
    expect(data.domainLabel).toBe("Temps d'écran");
    expect(data.options.map((o) => o.value)).toEqual(['moins_d_une_heure', '1_a_3_heures', 'plus_de_3_heures']);
    expect(data.options[2].score).toBe(20);
  });

  it('conserve la valeur d’une réponse existante lors d’une modification', () => {
    const data = parseInput({ ...validChoice, options: [{ label: 'Peu', value: 'low', score: 90 }, { label: 'Beaucoup', score: 10 }] });
    expect(data.options[0].value).toBe('low');
  });

  it('refuse une dimension, une tranche d’âge ou un intitulé invalides', () => {
    const errors = fieldErrors({ ...validChoice, domain: 'sport', ageSegments: ['0-2'], prompt: 'Ok' });
    expect(Object.keys(errors).sort()).toEqual(['ageSegments', 'domain', 'prompt']);
  });

  it('exige au moins deux réponses notées de 0 à 100', () => {
    expect(fieldErrors({ ...validChoice, options: [{ label: 'Oui', score: 50 }] }).options).toBeDefined();
    expect(fieldErrors({ ...validChoice, options: [{ label: 'Oui', score: 120 }, { label: 'Non', score: 0 }] }).options).toBeDefined();
    expect(fieldErrors({ ...validChoice, options: [{ label: 'Oui', score: '' }, { label: 'Non', score: 0 }] }).options).toBeDefined();
  });

  it('n’active l’échelle inversée que pour une question Likert', () => {
    expect(parseInput({ ...validChoice, reverseScale: true }).reverseScale).toBe(false);
    expect(parseInput({ ...validChoice, type: 'likert', reverseScale: true }).reverseScale).toBe(true);
  });
});

describe('scoreForAnswer et prise en compte dans le scoring', () => {
  it('utilise le score de l’option choisie', () => {
    const question = { type: 'single-choice', options: parseInput(validChoice).options };
    expect(scoreForAnswer(question, 'plus_de_3_heures')).toBe(20);
  });

  it('inverse une échelle de Likert marquée comme inversée', () => {
    expect(scoreForAnswer({ type: 'likert', reverseScale: true }, 5)).toBe(0);
    expect(scoreForAnswer({ type: 'likert', reverseScale: true }, 1)).toBe(100);
    expect(scoreForAnswer({ type: 'likert', reverseScale: false }, 5)).toBeUndefined();
  });

  it('note « Oui » comme préoccupant pour « Je passe beaucoup de temps devant des écrans » (7-11 ans)', () => {
    const { surveyQuestionsSeed } = require('../src/data/surveyQuestions.seed');
    const question = surveyQuestionsSeed.find((q) => q.code === 'A711_5');
    expect(question.prompt).toBe('Je passe beaucoup de temps devant des écrans');
    expect(scoreForAnswer(question, 'yes')).toBeLessThan(scoreForAnswer(question, 'no'));
  });

  it('le sous-score comportemental suit le score enregistré avec la réponse', () => {
    const subScores = calculateSubScores([
      { domain: 'screen_time', type: 'single-choice', answer: 'plus_de_3_heures', answerScore: 20, draft: false },
    ]);
    expect(subScores.comportemental).toBe(20);
  });
});
