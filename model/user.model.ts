import { MongooseModule, Prop, Schema, SchemaFactory, Virtual } from "@nestjs/mongoose";
import { IUser } from "../common/interface/user.interface.js";
import { GenderEnum, ProviderEnum, RoleEnum, UserStatusEnum } from "../common/enum/user.enum.js";
import { HydratedDocument } from "mongoose";
import { SecurityModule } from "../common/module/security.module.js";
import { SecurityService } from "../common/module/security.service.js";
import { LanguageEnum } from "../common/enum/security.enum.js";

@Schema({
    timestamps: true,
    autoIndex: true,
    toObject: {
        virtuals: true,
        transform: (_doc, ret: Record<string, any>) => {
            delete ret.password;
            delete ret.__v;
            return ret;
        },
    },
    toJSON: {
        virtuals: true,
        transform: (_doc, ret: Record<string, any>) => {
            delete ret.password;
            delete ret.__v;
            return ret;
        },
    },
    strictQuery: true
})
export class User implements IUser {
    @Prop({
        type: String,
        minLength: 2,
        maxLength: 25,
        required: true,
    })
    firstName: string;

    @Prop({
        type: String,
        minLength: 2,
        maxLength: 25,
        required: true,
    })
    lastName: string;



    @Virtual({
        set: function (this: IUser, value: string) {
            const [firstName, lastName] = value?.split(" ") || []
            this.firstName = firstName
            this.lastName = lastName
        },
        get: function (this: IUser) {
            return `${this.firstName} ${this.lastName}`
        }
    })
    username?: string | undefined;

    @Prop({
        type: String,
        required: true,
        unique: true,
    })
    email: string;

    @Prop({
        type: String,
        required: function (this: IUser): boolean {
            return this.provider === ProviderEnum.SYSTEM;
        },
    })
    password: string;

    @Prop({
        type: Number,
        enum: ProviderEnum,
        default: ProviderEnum.SYSTEM,
    })
    provider: ProviderEnum;


    @Prop({
        type: Number,
        enum: LanguageEnum,
    })
    lang: LanguageEnum | undefined;


    @Prop({ type: String })
    phone?: string | undefined;

    @Prop({ type: Date })
    DOB?: Date | undefined;

    @Prop({ type: String })
    confirmEmail?: string | undefined;

    @Prop({ type: String })
    image?: string;


    @Prop({ type: Date })
    changeCredentialsTime?: Date;


    @Prop({
        type: Number,
        enum: GenderEnum,
        default: GenderEnum.MALE,
    })
    gender: GenderEnum;

    @Prop({
        type: Number,
        enum: RoleEnum,
        default: RoleEnum.USER,
    })
    role: RoleEnum;


    @Prop({
        type: Number,
        enum: UserStatusEnum,
        default: UserStatusEnum.ACTIVE,
    })
    status: UserStatusEnum;

    @Prop({ type: Date })
    changeStatusAt?: Date;
}

const userSchema = SchemaFactory.createForClass(User);
export type HUser = HydratedDocument<IUser>


export const UserModel = MongooseModule.forFeatureAsync([
    {
        name: User.name,
        imports: [SecurityModule],
        inject: [SecurityService],
        useFactory: (securityService: SecurityService) => { 
            const schema = userSchema

            userSchema.pre(["findOne", "find", "countDocuments"], function () {
                const query = this.getFilter();
                if (query.paranoid !== false && query.status === undefined) {
                    this.setQuery({
                        ...query,
                        status: { $nin: [UserStatusEnum.ARCHIVE, UserStatusEnum.DELETED] },
                    });
                }
            });

            userSchema.pre(["updateOne", "updateMany", "findOneAndUpdate"], function () {
                const query = this.getFilter();
                const update = (this.getUpdate() ?? {}) as Record<string, any>;
                const nextStatus: UserStatusEnum | undefined =
                    update.status ?? update.$set?.status;

                if (nextStatus !== undefined) {
                    if (update.$set) {
                        update.$set.changeStatusAt = new Date();
                    } else {
                        update.changeStatusAt = new Date();
                    }
                    this.setUpdate(update);
                }

                if (query.paranoid !== false && query.status === undefined) {
                    this.setQuery({
                        ...query,
                        status: { $nin: [UserStatusEnum.ARCHIVE, UserStatusEnum.DELETED] },
                    });
                }
            });

            userSchema.pre("aggregate", function () {
                const options = (this as { options?: { paranoid?: boolean } }).options;
                if (options?.paranoid === false) {
                    return;
                }
                const pipeline = this.pipeline();
                const hasStatusMatch = pipeline.some(
                    (stage) =>
                        "$match" in stage &&
                        stage.$match !== null &&
                        typeof stage.$match === "object" &&
                        "status" in stage.$match,
                );
                if (!hasStatusMatch) {
                    pipeline.unshift({
                        $match: {
                            status: { $nin: [UserStatusEnum.ARCHIVE, UserStatusEnum.DELETED] },
                        },
                    });
                }
            });

            userSchema.pre(["deleteOne", "deleteMany", "findOneAndDelete"], function () {
                const query = this.getFilter();
                if (query._force !== true && query.status === undefined) {
                    this.setQuery({
                        ...query,
                        status: { $in: [UserStatusEnum.ARCHIVE, UserStatusEnum.DELETED] },
                    });
                }
            });

            userSchema.pre("save", async function (this: HUser & { wasNew: boolean }) {
                if (this.isModified("password") && this.password) {
                    this.password = await securityService.hash(this.password);
                }
                if (this.isModified("phone") && this.phone) {
                    this.phone = await securityService.encryption(this.phone);
                }
            });
            return schema;
        },
    }
])