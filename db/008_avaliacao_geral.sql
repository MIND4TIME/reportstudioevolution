-- Avaliação = geral (igual para todos os programas): as regras dela guardam-se com programa null.
-- Assessment continua por programa.
alter table report_hidden_questions alter column programa drop not null;
