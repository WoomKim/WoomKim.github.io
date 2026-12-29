// Everything about you that is not a post, a paper or a project.
// Leave a link empty ('') and it will not be shown.
export default {
  name: 'Woomin Kim',
  nativeName: '김우민',
  description:
    'Woomin Kim studies computer science at Sungkyunkwan University and researches AI and security at SecAI Lab.',

  email: '',
  github: 'https://github.com/WoomKim',
  scholar: '',

  // Shown on the first page, joined into one sentence.
  interests: ['Language model security', 'anomaly detection'],

  // Posts and news may only use these topics. A typo stops the build,
  // so the list never splits into "LLM Security" and "LLM security".
  topics: ['LLM security', 'Anomaly detection', 'Competitions', 'Tools'],

  // Where the morning job saves the daily news: index.json and one file for each day.
  briefings: 'https://raw.githubusercontent.com/WoomKim/personal_assistant/main/docs/data',
};
