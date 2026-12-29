"""用内存里的旧表和新表验证只读检查条件，不代替 MySQL 迁移演练。"""
import sqlite3
import unittest
from pathlib import Path


class DiceReleasePrecheck(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.create_function("DATABASE", 0, lambda: "fixture")
        self.db.create_function("NOW", 0, lambda: "new")
        self.db.executescript("""
            ATTACH ':memory:' AS information_schema;
            CREATE TABLE information_schema.columns(table_schema,table_name,column_name,column_type,
                character_set_name,collation_name,is_nullable,column_default);
            INSERT INTO information_schema.columns VALUES
                ('fixture','cms_activity','description','varchar(500)','utf8mb4','utf8mb4_general_ci','YES',NULL),
                ('fixture','ums_member','id','bigint',NULL,NULL,'NO',NULL);
            CREATE TABLE cms_topic(id,selling_started_at,sale_end_at,update_by,update_time);
            INSERT INTO cms_topic(id,selling_started_at,sale_end_at) VALUES (9914201,NULL,NULL),(9914501,'old',NULL),(1,NULL,NULL);
            CREATE TABLE cms_topic_chapter(topic_id,id,location_count,update_by,update_time);
            INSERT INTO cms_topic_chapter(topic_id,id,location_count) VALUES (9913801,9913812,3),(9913801,9913813,3),
                (9914501,9914511,1),(9914501,9914512,1),(9914501,9914513,1),(9914501,9914514,1);
        """)

    def check(self):
        path = Path(__file__).resolve().parents[1] / 'chengyinhub-admin/sql/_precheck_dice_release_20261228.sql'
        sql = path.read_text(encoding="utf-8")
        self.db.execute("PRAGMA query_only=ON")
        try:
            return {name: (ready, done) for name, ready, done in self.db.execute(sql)}
        finally:
            self.db.execute("PRAGMA query_only=OFF")

    def test_before_and_after(self):
        names = ['description', 'pet', 'sale_dates', 'chapter_counts']
        self.assertEqual({k: (1, 0) for k in names}, self.check())
        self.db.executescript("""
            UPDATE information_schema.columns SET column_type='varchar(8000)' WHERE column_name='description';
            INSERT INTO information_schema.columns VALUES
                ('fixture','ums_member','pet','varchar(16)','utf8mb4','utf8mb4_general_ci','YES',NULL);
        """)
        migration = Path(__file__).resolve().parents[1] / 'chengyinhub-admin/sql/migration_20261222_review1221_route_data.sql'
        for run in range(2):
            before = self.db.total_changes
            self.db.executescript(migration.read_text(encoding="utf-8"))
            self.assertEqual(9 if run == 0 else 0, self.db.total_changes - before)
            self.assertEqual({k: (1, 1) for k in names}, self.check())
            self.assertEqual(('old',), self.db.execute("SELECT selling_started_at FROM cms_topic WHERE id=9914501").fetchone())
            self.assertEqual((1, None, None, None, None), self.db.execute("SELECT * FROM cms_topic WHERE id=1").fetchone())

    def test_unexpected_schema_or_rows(self):
        self.db.executescript("""
            UPDATE information_schema.columns SET column_type='text' WHERE column_name='description';
            INSERT INTO information_schema.columns VALUES
                ('fixture','ums_member','pet','varchar(4)','utf8mb4','utf8mb4_general_ci','NO',NULL);
            UPDATE cms_topic SET selling_started_at=NULL WHERE id=9914501;
            UPDATE cms_topic_chapter SET topic_id=0 WHERE id=9914511;
        """)
        for name, result in self.check().items():
            self.assertEqual((0, 0), result, name)
