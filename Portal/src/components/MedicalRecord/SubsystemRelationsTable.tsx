"use client";

import {
    SubsystemRelation,
    SubsystemType,
    RelationshipStatus,
    toSubsystemMap,
    toggleSubsystemRelation,
} from "@/src/types/MedicalRecord";
import styles from "./subsystem-relations-table.module.css";
import { useEnumLabels } from "@/src/i18n/enumLabels";
import { useTranslations } from "next-intl";

type SubsystemRelationsTableProps = {
    relations: SubsystemRelation[];
    onChange: (relations: SubsystemRelation[]) => void;
};

const DISFUNCTIONAL_SUBCATEGORIES = [
    { key: "communication", status: RelationshipStatus.DISFUNCIONAL_COMUNICACION },
    { key: "hierarchy", status: RelationshipStatus.DISFUNCIONAL_JERARQUIA },
    { key: "limits", status: RelationshipStatus.DISFUNCIONAL_LIMITES },
] as const;

export function SubsystemRelationsTable({
    relations,
    onChange,
}: SubsystemRelationsTableProps) {
    const labels = useEnumLabels();
    const t = useTranslations("Records");
    const subsystemMap = toSubsystemMap(relations);

    const handleCellClick = (subsystem: SubsystemType, status: RelationshipStatus) => {
        const updated = toggleSubsystemRelation(relations, subsystem, status);
        onChange(updated);
    };

    return (
        <div className={styles.container}>
            <div className={styles.tableWrapper}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th className={`${styles.headerCell} ${styles.labelCol}`}>
                                {t("subsystem")}
                            </th>
                            <th className={`${styles.headerCell} ${styles.funcHead}`}>
                                {labels.relationshipStatus(RelationshipStatus.FUNCIONAL)}
                            </th>
                            <th
                                className={`${styles.headerCell} ${styles.funcHead}`}
                                colSpan={DISFUNCTIONAL_SUBCATEGORIES.length}
                            >
                                {labels.relationshipStatus(RelationshipStatus.DISFUNCIONAL)}
                            </th>
                        </tr>
                        <tr>
                            <th className={`${styles.subHeaderCell} ${styles.labelCol}`} />
                            <th className={`${styles.subHeaderCell} ${styles.funcSub}`} />
                            {DISFUNCTIONAL_SUBCATEGORIES.map(({ key }) => (
                                <th key={key} className={styles.subHeaderCell}>
                                    {t(key)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {Object.values(SubsystemType).map((subsystem) => (
                            <tr key={subsystem} className={styles.row}>
                                <td className={styles.rowHeader}>
                                    {labels.subsystem(subsystem)}
                                </td>
                                <td
                                    className={`${styles.cell} ${styles.cellFunc}`}
                                    onClick={() => handleCellClick(subsystem, RelationshipStatus.FUNCIONAL)}
                                    data-testid={`subsystem-${subsystem}-${RelationshipStatus.FUNCIONAL}`}
                                >
                                    {subsystemMap[ subsystem ]?.[ RelationshipStatus.FUNCIONAL ] && (
                                        <span className={`${styles.mark} ${styles.markFunc}`} data-testid={`subsystem-${subsystem}-${RelationshipStatus.FUNCIONAL}-mark`}>✓</span>
                                    )}
                                </td>
                                {DISFUNCTIONAL_SUBCATEGORIES.map(({ key, status }) => (
                                    <td
                                        key={`${subsystem}-${key}`}
                                        className={`${styles.cell} ${styles.cellDysfunc}`}
                                        onClick={() => handleCellClick(subsystem, status)}
                                        data-testid={`subsystem-${subsystem}-${status}`}
                                    >
                                        {subsystemMap[ subsystem ]?.[ status ] && (
                                            <span className={`${styles.mark} ${styles.markDysfunc}`} data-testid={`subsystem-${subsystem}-${status}-mark`}>✓</span>
                                        )}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}