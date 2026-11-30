-- Google Drive file id of each design's picture (from Design Master column File_ID). Read with the existing designs policies.
alter table core.designs add column image_file_id text;
