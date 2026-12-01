-- Optional catalog fixtures for local development. No marketplace listings are seeded.
insert into public.books(id,title,authors,language,publication_year,genres,description)
values
 ('00000000-0000-4000-8000-000000000021','The Blue Umbrella',array['Ruskin Bond'],'eng',1980,array['Fiction'],'Local catalog fixture.'),
 ('00000000-0000-4000-8000-000000000022','Seto Dharti',array['Amar Neupane'],'nep',2012,array['Fiction'],'Local catalog fixture.'),
 ('00000000-0000-4000-8000-000000000023','The Little Prince',array['Antoine de Saint-Exupéry'],'eng',1943,array['Fiction','Children'],'Local catalog fixture.')
on conflict(id) do nothing;
