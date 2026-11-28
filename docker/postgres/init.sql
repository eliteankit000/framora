-- Initialize Postgres databases and roles for FRAMORA dev and test

CREATE DATABASE framora_dev;
CREATE DATABASE framora_test;

\c framora_dev;

CREATE ROLE framora_api WITH LOGIN;
CREATE ROLE framora_worker WITH LOGIN;
CREATE ROLE framora_runner WITH LOGIN;

GRANT ALL PRIVILEGES ON DATABASE framora_dev TO postgres;
GRANT CONNECT ON DATABASE framora_dev TO framora_api, framora_worker, framora_runner;

\c framora_test;

GRANT ALL PRIVILEGES ON DATABASE framora_test TO postgres;
GRANT CONNECT ON DATABASE framora_test TO framora_api, framora_worker, framora_runner;
