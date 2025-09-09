import express from "express";
import pg from "pg";
import cors from "cors";

const app = express();
app.use(cors());

const pool = new pg.Pool({
  user: process.env.PGUSER,
  host: process.env.PGHOST,
  database: process.env.PGDATABASE,
  password: process.env.PGPASSWORD,
  port: process.env.PGPORT,
  ssl: { rejectUnauthorized: false }, // 🔑 required for Neon/Render
});

// ✅ Get available years
app.get("/years", async (req, res) => {
  try {
    const result = await pool.query("SELECT DISTINCT year FROM recap ORDER BY year;");
    res.json(result.rows.map(r => r.year));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database query failed" });
  }
});

// ✅ Get grade analysis percentage (batch-wise) for a given year
app.get("/analysis", async (req, res) => {
  const { year } = req.query;
  const query = `
    WITH student_totals AS (
      SELECT 
          m.regno,
          r.class AS batch,
          r.year,
          r.semester,
          SUM(m.marks) AS total_marks
      FROM marks m
      JOIN recap r ON m.rid = r.rid
      WHERE r.year = $1
      GROUP BY m.regno, r.class, r.year, r.semester
    ),
    grade_assigned AS (
      SELECT 
          s.regno,
          s.batch,
          s.year,
          s.semester,
          g.grade
      FROM student_totals s
      JOIN grade g ON s.total_marks BETWEEN g.start AND g.end
    )
    SELECT 
        batch,
        semester,
        COUNT(*) FILTER (WHERE grade = 'A+') * 100.0 / COUNT(*) AS "A+",
        COUNT(*) FILTER (WHERE grade = 'A') * 100.0 / COUNT(*) AS "A",
        COUNT(*) FILTER (WHERE grade = 'B+') * 100.0 / COUNT(*) AS "B+",
        COUNT(*) FILTER (WHERE grade = 'B') * 100.0 / COUNT(*) AS "B",
        COUNT(*) FILTER (WHERE grade = 'B-') * 100.0 / COUNT(*) AS "B-",
        COUNT(*) FILTER (WHERE grade = 'C+') * 100.0 / COUNT(*) AS "C+",
        COUNT(*) FILTER (WHERE grade = 'C') * 100.0 / COUNT(*) AS "C",
        COUNT(*) FILTER (WHERE grade = 'C-') * 100.0 / COUNT(*) AS "C-",
        COUNT(*) FILTER (WHERE grade = 'D') * 100.0 / COUNT(*) AS "D",
        COUNT(*) FILTER (WHERE grade = 'F') * 100.0 / COUNT(*) AS "F"
    FROM grade_assigned
    GROUP BY batch, semester
    ORDER BY batch, semester;
  `;
  try {
    const result = await pool.query(query, [year]);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database query failed" });
  }
});

app.listen(5000, () => console.log("✅ Server running on http://localhost:5000"));
