-- Run after attempting all three transfers in the wizard.
SELECT COUNT(*)=3 AS success_count FROM hexora_mig_test_target.success_case;
SELECT COUNT(*)=0 AS success_values FROM hexora_mig_test_source.success_case s LEFT JOIN hexora_mig_test_target.success_case t ON s.id=t.id WHERE t.id IS NULL OR NOT(s.amount <=> t.amount);
SELECT COUNT(*)=1 AND MIN(id)=2 AS conflict_rollback FROM hexora_mig_test_target.conflict_case;
SELECT COUNT(*)=0 AS mismatch_blocked FROM hexora_mig_test_target.zero_case;
