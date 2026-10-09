WITH FilteredResult_Banco_Estado AS (
    SELECT
        CodResultado,
        DesResuGestion,
        Tipo_Contacto,
        ROW_NUMBER() OVER(PARTITION BY CodResultado ORDER BY Activo DESC) AS rn
    FROM T_BancoEstado_Resultado
    WHERE Activo = 1
),
FilteredResult_Interno AS (
    SELECT
        CodResuGestion,
        DesResuGestion,
        Tipo_Contacto,
        ROW_NUMBER() OVER(PARTITION BY CodResuGestion ORDER BY Activo DESC) AS rn
    FROM TR_ResuGestion
    WHERE Activo = 1
),
FilteredResult_Los_Andes AS (
    SELECT
        Code_Resultado,
        Name_Resultado,
        Tipo_Contacto,
        ROW_NUMBER() OVER(PARTITION BY Code_Resultado ORDER BY Activo DESC) AS rn
    FROM T_Cyber_Caja_Los_Andes_Resultado
    WHERE Activo = 1
)
SELECT *
FROM (
    -- Bloque 1: Datos provenientes de TB_BancoEstado_Detalle
    SELECT 
        GES.Ges_RutCli           AS [RUT COMPLETO],
        GES.Ges_FecGes           AS [FECHA GESTION],
        GES.Ges_HorGes           AS [HORA GESTION],
        GES.Ges_Telefono         AS [TELEFONO],
        RES_BANCO.Tipo_Contacto  AS [COD TIPO CONTACTO],
        RES_BANCO.DesResuGestion  AS [RESULTADO GESTION],
        GES.Ges_GloResuGestion   AS [OBSERVACION],
        GES.Ges_FecCompromiso    AS [FECHA COMPROMISO],
        GES.Ges_Monto_Compromiso AS [MONTO COMPROMISO],
        GES.Ges_InsRut_Gestor    AS [RUT GESTOR],
        USU.Usu_Nombre           AS [NOMBRE GESTOR],
        GES.Ges_EmpCli           AS [COD CEDENTE],
        EMP.RazEmp               AS [NOMBRE CEDENTE],
        EMP.Agrupar_Empresas     AS [EMPRESA]
    FROM TB_BancoEstado_Detalle AS GES
    LEFT JOIN FilteredResult_Banco_Estado AS RES_BANCO 
        ON GES.Ges_Resultado = RES_BANCO.CodResultado AND RES_BANCO.rn = 1
    LEFT JOIN T_Empresas AS EMP 
        ON GES.Ges_EmpCli = EMP.RutEmp
    LEFT JOIN B_Usuario AS USU 
        ON GES.Ges_InsRut_Gestor = USU.Usu_Rut
    WHERE 
        GES.Ges_FecGes BETWEEN '{Inicio}' AND '{Termino}'
        AND GES.Ges_HorGes BETWEEN '{Hora_Inicio}' AND '{Hora_Termino}'
        AND GES.Ges_RutCli IS NOT NULL
        AND GES.Ges_HorGes IS NOT NULL
        AND GES.Ges_InsRut_Gestor IS NOT NULL

    UNION ALL

    -- Bloque 2: Datos provenientes de TB_Gestion (Fuente Interna)
    SELECT 
        GES.Ges_RutCli           AS [RUT COMPLETO],
        GES.Ges_FecGes           AS [FECHA GESTION],
        GES.Ges_HorGes           AS [HORA GESTION],
        GES.Ges_Telefono         AS [TELEFONO],
        RES_INTERNO.Tipo_Contacto  AS [COD TIPO CONTACTO],
        RES_INTERNO.DesResuGestion  AS [RESULTADO GESTION],
        GES.Ges_GloResuGestion   AS [OBSERVACION],
        GES.Ges_FecCompromiso    AS [FECHA COMPROMISO],
        GES.Ges_Monto_Compromiso AS [MONTO COMPROMISO],
        GES.Ges_InsRut_Gestor    AS [RUT GESTOR],
        USU.Usu_Nombre           AS [NOMBRE GESTOR],
        GES.Ges_EmpCli           AS [COD CEDENTE],
        EMP.RazEmp               AS [NOMBRE CEDENTE],
        EMP.Agrupar_Empresas     AS [EMPRESA]
    FROM TB_Gestion AS GES
    LEFT JOIN FilteredResult_Interno AS RES_INTERNO 
        ON GES.Ges_CodResuGestion = RES_INTERNO.CodResuGestion AND RES_INTERNO.rn = 1
    LEFT JOIN T_Empresas AS EMP 
        ON GES.Ges_EmpCli = EMP.RutEmp
    LEFT JOIN B_Usuario AS USU 
        ON GES.Ges_InsRut_Gestor = USU.Usu_Rut
    WHERE 
        GES.Ges_FecGes BETWEEN '{Inicio}' AND '{Termino}'
        AND GES.Ges_HorGes BETWEEN '{Hora_Inicio}' AND '{Hora_Termino}'
        AND GES.Ges_RutCli IS NOT NULL
        AND GES.Ges_HorGes IS NOT NULL
        AND GES.Ges_InsRut_Gestor IS NOT NULL

    UNION ALL

    -- Bloque 3: Datos provenientes de TB_Cyber_Caja_los_Andes_Detalle
    SELECT 
        GES.Ges_RutCli           AS [RUT COMPLETO],
        GES.Ges_FecGes           AS [FECHA GESTION],
        GES.Ges_HorGes           AS [HORA GESTION],
        GES.Ges_Telefono         AS [TELEFONO],
        RES_ANDES.Tipo_Contacto  AS [COD TIPO CONTACTO],
        RES_ANDES.Name_Resultado AS [RESULTADO GESTION],
        GES.Ges_GloResuGestion   AS [OBSERVACION],
        GES.Ges_Fecha_Compromiso AS [FECHA COMPROMISO],
        GES.Ges_Monto_Compromiso AS [MONTO COMPROMISO],
        GES.Ges_InsRut_Gestor    AS [RUT GESTOR],
        USU.Usu_Nombre           AS [NOMBRE GESTOR],
        GES.Ges_EmpCli           AS [COD CEDENTE],
        EMP.RazEmp               AS [NOMBRE CEDENTE],
        EMP.Agrupar_Empresas     AS [EMPRESA]
    FROM TB_Cyber_Caja_los_Andes_Detalle AS GES
    LEFT JOIN FilteredResult_Los_Andes AS RES_ANDES 
        ON GES.Ges_Code_Resultado = RES_ANDES.Code_Resultado AND RES_ANDES.rn = 1
    LEFT JOIN T_Empresas AS EMP 
        ON GES.Ges_EmpCli = EMP.RutEmp
    LEFT JOIN B_Usuario AS USU 
        ON GES.Ges_InsRut_Gestor = USU.Usu_Rut
    WHERE 
        GES.Ges_FecGes BETWEEN '{Inicio}' AND '{Termino}'
        AND GES.Ges_HorGes BETWEEN '{Hora_Inicio}' AND '{Hora_Termino}'
        AND GES.Ges_RutCli IS NOT NULL
        AND GES.Ges_HorGes IS NOT NULL
        AND GES.Ges_InsRut_Gestor IS NOT NULL
) AS T
WHERE [NOMBRE GESTOR] <> 'ADMINISTRADOR SISTEMA'
  AND [NOMBRE GESTOR] <> 'BOT AUTO-GESTION';