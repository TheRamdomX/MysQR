-- Esquema y datos de prueba de MysQR.
-- Postgres lo aplica solo al crear el volumen (docker-entrypoint-initdb.d).
-- Para regenerar la base: docker compose down -v && make up

CREATE TABLE Profesores (
    ID int PRIMARY KEY,
    Rut int,
    Nombre varchar,
    Apellido varchar,
    Rol int
);

CREATE TABLE Alumnos (
    ID int PRIMARY KEY,
    Rut int,
    Nombre varchar,
    NombreCompleto varchar,
    Email varchar
);

CREATE TABLE Asignaturas (
    ID SERIAL PRIMARY KEY,
    Codigo VARCHAR(20) UNIQUE NOT NULL,
    Nombre VARCHAR(100) NOT NULL
);

CREATE TABLE Secciones (
    ID SERIAL PRIMARY KEY,
    AsignaturaID int REFERENCES Asignaturas(ID),
    ProfesorID int REFERENCES Profesores(ID),
    Ubicacion varchar
);

CREATE TABLE Modulos (
    ID int PRIMARY KEY,
    Fecha date,
    HoraInicio time,
    HoraFin time
);

-- ID autogenerado: el servicio inserta sin ID (carga CSV).
CREATE TABLE ProgramacionClases (
    ID SERIAL PRIMARY KEY,
    SeccionID int REFERENCES Secciones(ID),
    ModuloID int REFERENCES Modulos(ID),
    TipoSesion int
);

-- ID autogenerado: el servicio inserta sin ID (carga CSV, registro de alumno).
CREATE TABLE Inscripciones (
    ID SERIAL PRIMARY KEY,
    AlumnoID int REFERENCES Alumnos(ID),
    SeccionID int REFERENCES Secciones(ID)
);

CREATE TABLE Asistencia (
    ID bigserial,
    AlumnoID int NOT NULL REFERENCES Alumnos(ID),
    SeccionID int NOT NULL REFERENCES Secciones(ID),
    ModuloID int NOT NULL REFERENCES Modulos(ID),
    FechaRegistro timestamp NOT NULL,
    ManualInd int NOT NULL,
    PRIMARY KEY (ID, SeccionID)
) PARTITION BY LIST (SeccionID);

CREATE TABLE ReporteAsistencia (
    ID bigserial,
    AlumnoID int NOT NULL REFERENCES Alumnos(ID),
    SeccionID int NOT NULL REFERENCES Secciones(ID),
    ModuloID int NOT NULL REFERENCES Modulos(ID),
    EstadoSesion varchar,
    PRIMARY KEY (ID, SeccionID)
) PARTITION BY LIST (SeccionID);

-- Partición propia para la sección de demo y una DEFAULT para las secciones
-- que se crean después (carga CSV), que si no fallarían al insertar.
CREATE TABLE asistencia_50 PARTITION OF Asistencia FOR VALUES IN (50);
CREATE TABLE asistencia_default PARTITION OF Asistencia DEFAULT;
CREATE TABLE reporte_asistencia_50 PARTITION OF ReporteAsistencia FOR VALUES IN (50);
CREATE TABLE reporte_asistencia_default PARTITION OF ReporteAsistencia DEFAULT;

CREATE TABLE QRGenerado (
    ID SERIAL PRIMARY KEY,
    ProfesorID int REFERENCES Profesores(ID),
    ModuloID int REFERENCES Modulos(ID),
    FechaRegistro timestamp,
    MAC varchar
);

CREATE TABLE LogIn (
    ID SERIAL PRIMARY KEY,
    Rol varchar,
    FechaRegistro timestamp,
    Rut int,
    MAC varchar
);

CREATE TABLE MACs (
    ID SERIAL PRIMARY KEY,
    AlumnoID int REFERENCES Alumnos(ID),
    FechaRegistro timestamp,
    MAC varchar
);

CREATE TABLE AUTH (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(20) NOT NULL,
    ProfesorID int REFERENCES Profesores(ID),
    AlumnoID int REFERENCES Alumnos(ID),
    Rut int NOT NULL,
    CONSTRAINT check_rol_id CHECK (
        (rol = 'profesor' AND ProfesorID IS NOT NULL AND AlumnoID IS NULL) OR
        (rol = 'alumno' AND AlumnoID IS NOT NULL AND ProfesorID IS NULL)
    )
);

-- ---------------------------------------------------------------------------
-- Datos de prueba
-- ---------------------------------------------------------------------------

INSERT INTO Profesores (ID, Rut, Nombre, Apellido, Rol) VALUES
    (1, 11111111, 'Juan', 'Pérez', 1),
    (2, 22222222, 'María', 'González', 1),
    (3, 33333333, 'Carlos', 'Rodríguez', 1);

INSERT INTO Alumnos (ID, Rut, Nombre, NombreCompleto, Email) VALUES
    (1, 11111111, 'Eduardo', 'Eduardo Valenzuela', 'eduardo.valenzuela@example.com'),
    (2, 22222222, 'Pedro', 'Pedro Sánchez', 'pedro.sanchez@example.com'),
    (3, 33333333, 'Laura', 'Laura Romero', 'laura.lopez@example.com'),
    (4, 44444444, 'Diego', 'Diego Ramírez', 'diego.ramirez@example.com'),
    (5, 55555555, 'Camila', 'Camila Torres', 'camila.torres@example.com');

INSERT INTO Asignaturas (ID, Nombre, Codigo) VALUES
    (50, 'MysQR', 'Feria01');

INSERT INTO Secciones (ID, AsignaturaID, ProfesorID, Ubicacion) VALUES
    (50, 50, 1, 'Sala Estudio');

-- Módulos: 7 bloques diarios desde 7 días atrás hasta 14 días adelante,
-- relativos a la fecha en que se crea la base. Las horas son locales: el
-- servidor corre con timezone America/Santiago (ver docker-compose.yml).
-- ID = día * 7 + bloque, con día 0 = CURRENT_DATE - 7.
INSERT INTO Modulos (ID, Fecha, HoraInicio, HoraFin)
SELECT d * 7 + b + 1,
       CURRENT_DATE - 7 + d,
       bloques.inicio,
       bloques.fin
FROM generate_series(0, 21) AS d
CROSS JOIN (VALUES
    (0, time '08:30', time '10:00'),
    (1, time '10:00', time '11:30'),
    (2, time '11:30', time '13:00'),
    (3, time '13:00', time '14:30'),
    (4, time '14:30', time '16:00'),
    (5, time '16:00', time '17:30'),
    (6, time '17:30', time '19:00')
) AS bloques(b, inicio, fin);

-- La sección de demo tiene clase en todos los módulos, así el profesor
-- siempre tiene una clase vigente dentro del horario 08:30-19:00.
INSERT INTO ProgramacionClases (SeccionID, ModuloID, TipoSesion)
SELECT 50, ID, 1 FROM Modulos ORDER BY ID;

INSERT INTO Inscripciones (AlumnoID, SeccionID) VALUES
    (1, 50), (2, 50), (3, 50), (4, 50), (5, 50);

-- Asistencia de ejemplo en el primer bloque de los días pasados.
INSERT INTO Asistencia (AlumnoID, SeccionID, ModuloID, FechaRegistro, ManualInd)
SELECT a.ID, 50, m.ID, m.Fecha + m.HoraInicio + interval '10 minutes', 0
FROM Modulos m
JOIN Alumnos a ON (a.ID + m.ID) % 3 <> 0
WHERE m.Fecha < CURRENT_DATE AND m.HoraInicio = time '08:30';

INSERT INTO QRGenerado (ProfesorID, ModuloID, FechaRegistro, MAC) VALUES
    (1, 1, CURRENT_TIMESTAMP, '00:1B:44:11:3A:B7'),
    (2, 3, CURRENT_TIMESTAMP, '00:0D:3C:04:78:5B'),
    (3, 5, CURRENT_TIMESTAMP, '00:1C:B3:08:76:21');

INSERT INTO LogIn (Rol, FechaRegistro, Rut, MAC) VALUES
    ('profesor', CURRENT_TIMESTAMP, 11111111, '00:1B:44:11:3A:B7'),
    ('alumno', CURRENT_TIMESTAMP, 11111111, '00:0D:3C:04:78:5B');

INSERT INTO MACs (AlumnoID, FechaRegistro, MAC) VALUES
    (1, CURRENT_TIMESTAMP, '00:1B:44:11:3A:B7'),
    (2, CURRENT_TIMESTAMP, '00:0D:3C:04:78:5B'),
    (3, CURRENT_TIMESTAMP, '00:1C:B3:08:76:21');

-- Credenciales (la contraseña se compara en texto plano en qr/pkg/database).
INSERT INTO AUTH (username, password_hash, rol, ProfesorID, AlumnoID, Rut) VALUES
    ('MysQR',   'password', 'profesor', 1, NULL, 11111111),
    ('alumno1', 'password', 'alumno', NULL, 1, 11111111),
    ('alumno2', 'password', 'alumno', NULL, 2, 22222222),
    ('alumno3', 'password', 'alumno', NULL, 3, 33333333),
    ('alumno4', 'password', 'alumno', NULL, 4, 44444444),
    ('alumno5', 'password', 'alumno', NULL, 5, 55555555);

-- Las secuencias deben quedar por sobre los IDs insertados a mano.
SELECT setval(pg_get_serial_sequence('asignaturas', 'id'), (SELECT max(ID) FROM Asignaturas));
SELECT setval(pg_get_serial_sequence('secciones', 'id'), (SELECT max(ID) FROM Secciones));

-- ---------------------------------------------------------------------------
-- Funciones de reporte
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION obtener_asistencia_por_seccion(seccion_id_input INT)
RETURNS JSONB AS $$
DECLARE
reporte JSONB;
BEGIN

    -- paso 0: borrar registros de ReporteAsistencia para la seccion
DELETE FROM ReporteAsistencia WHERE SeccionID = seccion_id_input;

-- Paso 1: Insertar en ReporteAsistencia las sesiones programadas
INSERT INTO ReporteAsistencia (AlumnoID, SeccionID, ModuloID, EstadoSesion)
SELECT
    i.AlumnoID,
    seccion_id_input,
    pc.ModuloID,
    'ausente'
FROM Inscripciones i
         JOIN ProgramacionClases pc ON pc.SeccionID = seccion_id_input
         LEFT JOIN ReporteAsistencia ra ON ra.AlumnoID = i.AlumnoID
    AND ra.ModuloID = pc.ModuloID
    AND ra.SeccionID = seccion_id_input
WHERE i.SeccionID = seccion_id_input
  AND ra.ID IS NULL;

-- Paso 2: Actualizar registros existentes en ReporteAsistencia según Asistencia real
UPDATE ReporteAsistencia ra
SET EstadoSesion = 'presente'
    FROM Asistencia a
WHERE ra.AlumnoID = a.AlumnoID
  AND ra.SeccionID = a.SeccionID
  AND ra.ModuloID = a.ModuloID
  AND ra.SeccionID = seccion_id_input;

-- Paso 3: Generar el JSON final agrupado
SELECT jsonb_agg(estudiante_data) INTO reporte
FROM (
         SELECT
             a.ID as estudiante_id,
             a.NombreCompleto AS estudiante,
             jsonb_object_agg(
                 to_char(m.Fecha, 'MM-DD'),
                 jsonb_build_object(
                     'estado', CASE
                                  WHEN ra.EstadoSesion ILIKE 'presente' THEN '🟢'
                                  ELSE '🔴'
                     END,
                     'alumno_id', a.ID,
                     'modulo_id', m.ID
                 )
                 -- Varias sesiones el mismo día comparten clave MM-DD y la
                 -- última gana: se ordena para que gane una 'presente'.
                 ORDER BY m.Fecha, ra.EstadoSesion ILIKE 'presente', m.HoraInicio
             ) AS asistencia
         FROM ReporteAsistencia ra
                  JOIN Alumnos a ON a.ID = ra.AlumnoID
                  JOIN Modulos m ON m.ID = ra.ModuloID
         WHERE ra.SeccionID = seccion_id_input
         GROUP BY a.ID, a.NombreCompleto
         ORDER BY a.NombreCompleto
     ) AS estudiante_data;

RETURN reporte;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION obtener_asistencia_estudiante_seccion(seccion_id_input INT, alumno_id_input INT)
RETURNS JSONB AS $$
DECLARE
reporte JSONB;
    estudiante_existe BOOLEAN;
    seccion_existe BOOLEAN;
BEGIN
    -- Verificar que el estudiante existe
SELECT EXISTS(SELECT 1 FROM Alumnos WHERE ID = alumno_id_input) INTO estudiante_existe;
IF NOT estudiante_existe THEN
        RAISE EXCEPTION 'El estudiante con ID % no existe', alumno_id_input;
END IF;

    -- Verificar que la sección existe
SELECT EXISTS(SELECT 1 FROM Secciones WHERE ID = seccion_id_input) INTO seccion_existe;
IF NOT seccion_existe THEN
        RAISE EXCEPTION 'La sección con ID % no existe', seccion_id_input;
END IF;

    -- paso 0: borrar registros de ReporteAsistencia para la seccion y alumno
DELETE FROM ReporteAsistencia
WHERE SeccionID = seccion_id_input
  AND AlumnoID = alumno_id_input;

-- Paso 1: Insertar en ReporteAsistencia las sesiones programadas
INSERT INTO ReporteAsistencia (AlumnoID, SeccionID, ModuloID, EstadoSesion)
SELECT
    alumno_id_input,
    seccion_id_input,
    pc.ModuloID,
    'ausente'
FROM ProgramacionClases pc
         LEFT JOIN ReporteAsistencia ra ON ra.AlumnoID = alumno_id_input
    AND ra.ModuloID = pc.ModuloID
    AND ra.SeccionID = seccion_id_input
WHERE pc.SeccionID = seccion_id_input
  AND ra.ID IS NULL;

-- Paso 2: Actualizar registros existentes en ReporteAsistencia según Asistencia real
UPDATE ReporteAsistencia ra
SET EstadoSesion = 'presente'
    FROM Asistencia a
WHERE ra.AlumnoID = a.AlumnoID
  AND ra.SeccionID = a.SeccionID
  AND ra.ModuloID = a.ModuloID
  AND ra.SeccionID = seccion_id_input
  AND ra.AlumnoID = alumno_id_input;

-- Paso 3: Generar el JSON final
SELECT jsonb_build_object(
               'estudiante', a.NombreCompleto,
               'asistencia', COALESCE(
                       jsonb_object_agg(
                               to_char(m.Fecha, 'MM-DD'),
                               CASE
                                   WHEN ra.EstadoSesion ILIKE 'presente' THEN '🟢'
                                   ELSE '🔴'
                                   END
                                   ORDER BY m.Fecha, ra.EstadoSesion ILIKE 'presente', m.HoraInicio
                       ),
                       '{}'::jsonb
                             )
       ) INTO reporte
FROM ReporteAsistencia ra
         JOIN Alumnos a ON a.ID = ra.AlumnoID
         JOIN Modulos m ON m.ID = ra.ModuloID
WHERE ra.SeccionID = seccion_id_input
  AND ra.AlumnoID = alumno_id_input
GROUP BY a.ID, a.NombreCompleto;

-- Si no hay datos, devolver un objeto con asistencia vacía
IF reporte IS NULL THEN
SELECT jsonb_build_object(
               'estudiante', (SELECT NombreCompleto FROM Alumnos WHERE ID = alumno_id_input),
               'asistencia', '{}'::jsonb
       ) INTO reporte;
END IF;

RETURN reporte;
END;
$$ LANGUAGE plpgsql;