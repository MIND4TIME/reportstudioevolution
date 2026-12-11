-- Seed inicial das equivalências (ADR 0004), 11 dez 2026. Idempotente.
-- Aplicar: psql "$DATABASE_URL" -f db/seed/equivalencias-2026-12-11.sql  (depois de db/015_equivalencias.sql)
-- Textos copiados tal e qual dos dados (rse_responses) e da curadoria (report_question_labels /
-- report_text_questions). Comparação no relatório é normalizada (curadoriaKey).

insert into report_metricas (chave, tipo, rotulo_pt, rotulo_en, titulo_pt, titulo_en, sort_order) values
  ('trainer',          'numerica', 'FORMADOR',        'TRAINER',     null, null, 1),
  ('perspectives',     'numerica', 'PERSPETIVAS',     'PERSPECTIVE', null, null, 2),
  ('development',      'numerica', 'DESENVOLVIMENTO', 'DEVELOPMENT', null, null, 3),
  ('recommend',        'numerica', 'RECOMENDARIA?',   'RECOMMEND?',  null, null, 4),
  ('reasons',          'aberta',   null, null, '05. Quais as principais razões da sua avaliação na pergunta anterior?', '05. What are the main reasons for your recommendation?', null),
  ('comments',         'aberta',   null, null, '06. Algum comentário ou sugestão adicional?', '06. Any additional comments or suggestions?', null),
  ('cio_comunicar',    'numerica', null, null, '1. Como classificaria, globalmente, a sua capacidade de comunicar?', '01. How would you, globally, rate your ability to communicate?', null),
  ('cio_retirar',      'aberta',   null, null, '3. Uma vez que este programa trata de COMUNICAÇÃO, o que seria útil retirar dele?', '02. Given that this program is about COMMUNICATION what would be great for you to take from it?', null),
  ('cio_diferenca',    'aberta',   null, null, '4. Onde é que essa diferença seria visível? Em que situações específicas seria mais evidente essa alteração?', '03. Where would that difference be visible? In which specific situations would that change be more evident?', null),
  ('cio_comentarios',  'aberta',   null, null, '5. Algum comentário adicional? (opcional)', '04. Any additional comments? (optional)', null)
on conflict (chave) do nothing;

insert into report_question_equivalences (question, chave, idioma) values
  -- avaliação: TRAINER ← FORMADOR
  ('01. O/a formador/a reunia a experiência e a competência certas para abordar a temática em questão e liderou produtivamente o programa no tempo de que dispôs.', 'trainer', 'pt'),
  ('01. Os formadores reuniam a experiência e a competência certas para abordar a temática em questão e lideraram produtivamente o programa no tempo de que dispuseram.', 'trainer', 'pt'),
  ('The trainer demonstrated both the experience and the right skills to approach the theme and led the program productively.', 'trainer', 'en'),
  ('01. The trainer demonstrated the experience and skills to approach the theme and led the program productively.', 'trainer', 'en'),
  -- PERSPECTIVE ← PERSPETIVAS
  ('02. Esta experiência de aprendizagem deu-me a oportunidade de pensar e obter novas perspetivas sobre o meu trabalho.', 'perspectives', 'pt'),
  ('02. Esta experiência de aprendizagem deu-me a oportunidade de pensar e obter novas perspetivas sobre mim e o meu trabalho.', 'perspectives', 'pt'),
  ('This learning experience has given me an opportunity to think about and gain new perspectives about my work.', 'perspectives', 'en'),
  ('02. This learning experience has allowed me to think and gain new perspectives about my work.', 'perspectives', 'en'),
  -- DEVELOPMENT ← DESENVOLVIMENTO
  ('03. O programa foi útil para o meu desenvolvimento pessoal/profissional.', 'development', 'pt'),
  ('03. O programa endereçou temáticas relevantes para mim e foi útil para o meu desenvolvimento pessoal/profissional.', 'development', 'pt'),
  ('This program has been useful for my professional and personal development.', 'development', 'en'),
  ('03. This program has been useful for my professional and personal development.', 'development', 'en'),
  -- RECOMMEND? ← RECOMENDARIA?
  ('04. Qual a probabilidade de recomendar este programa a um colega ou amigo?', 'recommend', 'pt'),
  ('04. Qual a probabilidade de recomendar este programa a um colega ou amigo', 'recommend', 'pt'),
  ('How likely are you to recommend this training program to a colleague within your organization or professional network?', 'recommend', 'en'),
  ('07. How likely are you to recommend this training program to a colleague within your organization or professional network', 'recommend', 'en'),
  -- perguntas abertas da avaliação
  ('05. Quais as principais razões da sua avaliação na pergunta anterior?', 'reasons', 'pt'),
  ('07. Quais as principais razões da sua avaliação na pergunta anterior?', 'reasons', 'pt'),
  ('05. What are the main reasons for your recommendation?', 'reasons', 'en'),
  ('08. What are the main reasons for your recommendation?', 'reasons', 'en'),
  ('06. Algum comentário ou sugestão adicional?', 'comments', 'pt'),
  ('09. Algum comentário ou sugestão adicional?', 'comments', 'pt'),
  ('06. Any additional comments or suggestions?', 'comments', 'en'),
  -- assessment CIO (form EN atual ↔ form PT antigo)
  ('01. How would you, globally, rate your ability to communicate?', 'cio_comunicar', 'en'),
  ('1. Como classificaria, globalmente, a sua capacidade de comunicar? *', 'cio_comunicar', 'pt'),
  ('02. Given that this program is about COMMUNICATION what would be great for you to take from it?', 'cio_retirar', 'en'),
  ('3.Uma vez que este programa trata de COMUNICAÇÃO, o que seria útil retirar dele? *', 'cio_retirar', 'pt'),
  ('3. Uma vez que este programa trata de COMUNICAÇÃO, o que seria útil retirar dele? *', 'cio_retirar', 'pt'),
  ('03. Where would that difference be visible? In which specific situations would that change be more evident?', 'cio_diferenca', 'en'),
  ('4.Onde é que essa diferença seria visível? Em que situações específicas seria mais evidente essa alteração?  *', 'cio_diferenca', 'pt'),
  ('4. Onde é que essa diferença seria visível? Em que situações específicas seria mais evidente essa alteração?', 'cio_diferenca', 'pt'),
  ('04. Any additional comments? (optional)', 'cio_comentarios', 'en'),
  ('5.Algum comentário adicional? (opcional)', 'cio_comentarios', 'pt'),
  (' 5. Algum comentário adicional? (opcional)', 'cio_comentarios', 'pt')
on conflict (question) do nothing;
