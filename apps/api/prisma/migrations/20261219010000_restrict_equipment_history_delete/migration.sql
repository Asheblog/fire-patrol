ALTER TABLE "inspection_tasks" DROP CONSTRAINT "inspection_tasks_equipment_id_fkey",
  ADD CONSTRAINT "inspection_tasks_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "inspection_logs" DROP CONSTRAINT "inspection_logs_equipment_id_fkey",
  ADD CONSTRAINT "inspection_logs_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "issues" DROP CONSTRAINT "issues_equipment_id_fkey",
  ADD CONSTRAINT "issues_equipment_id_fkey" FOREIGN KEY ("equipment_id") REFERENCES "equipments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
