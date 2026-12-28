-- Run ONLY on a disposable local MySQL/MariaDB instance. No DROP statements.
CREATE DATABASE hexora_mig_test_source;
CREATE DATABASE hexora_mig_test_target;
CREATE TABLE hexora_mig_test_source.success_case (id BIGINT UNSIGNED PRIMARY KEY, amount BIGINT NULL) ENGINE=InnoDB;
CREATE TABLE hexora_mig_test_target.success_case LIKE hexora_mig_test_source.success_case;
INSERT INTO hexora_mig_test_source.success_case VALUES (1,NULL),(2,-9223372036854775808),(18446744073709551615,9223372036854775807);
CREATE TABLE hexora_mig_test_source.conflict_case (id INT PRIMARY KEY) ENGINE=InnoDB;
CREATE TABLE hexora_mig_test_target.conflict_case LIKE hexora_mig_test_source.conflict_case;
INSERT INTO hexora_mig_test_source.conflict_case VALUES (1),(2),(3);
INSERT INTO hexora_mig_test_target.conflict_case VALUES (2);
CREATE TABLE hexora_mig_test_source.zero_case (id INT AUTO_INCREMENT PRIMARY KEY) ENGINE=InnoDB;
CREATE TABLE hexora_mig_test_target.zero_case LIKE hexora_mig_test_source.zero_case;
-- Use a non-auto-increment source for a metadata mismatch test.
ALTER TABLE hexora_mig_test_source.zero_case MODIFY id INT NOT NULL;
INSERT INTO hexora_mig_test_source.zero_case VALUES (0);
